"""HTTP boundary tests with a deterministic CLI fixture, not real model inference."""
import unittest, tempfile, subprocess, pathlib, sys, urllib.request, urllib.error, json, os

# The stand-in for llama-cli. It answers normally unless the task asks it to fail in one of the
# ways a real model run fails: out of memory, an unsupported architecture, a crash with nothing
# said, or no generated text.
FIXTURE = r"""
import sys
prompt = open(sys.argv[sys.argv.index('-f') + 1], encoding='utf-8').read()
if 'FAIL:oom' in prompt: sys.stderr.write('ggml_backend: failed to allocate 4096 MiB\n'); sys.exit(1)
if 'FAIL:arch' in prompt: sys.stderr.write("error: unknown model architecture: 'mamba9'\n"); sys.exit(1)
if 'FAIL:crash' in prompt: sys.exit(139)
if 'FAIL:empty' in prompt: sys.exit(0)
print("fixture response")
"""

class RunnerBoundary(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        root=pathlib.Path(cls.tmp.name)
        model=root/'audit.gguf';model.write_bytes(b'GGUFtest-only')
        cli=root/'fixture-cli';cli.write_text('#!'+sys.executable+'\n'+FIXTURE);cli.chmod(0o700)
        cls.proc=subprocess.Popen([sys.executable,str(pathlib.Path(__file__).resolve().parents[1]/'public/agenetic-runner.py'),'--models-dir',str(root/'models'),'--model',str(model),'--llama-cli',str(cli)],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        cls.proc.stdout.readline();cls.proc.stdout.readline()
        cls.key=cls.proc.stdout.readline().strip().split(': ',1)[1]
    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate();cls.proc.wait(timeout=5);cls.tmp.cleanup()
    def request(self,path='/status',method='GET',origin='https://groundplanes.com',key=None,payload=None):
        headers={'Origin':origin,'Authorization':'Bearer '+(self.key if key is None else key),'Content-Type':'application/json'}
        r=urllib.request.Request('http://127.0.0.1:7871'+path,method=method,headers=headers,data=None if payload is None else json.dumps(payload).encode())
        try:
            with urllib.request.urlopen(r,timeout=5) as out:return out.status,json.loads(out.read() or b'{}')
        except urllib.error.HTTPError as e:return e.code,json.loads(e.read())
    def test_authenticated_status(self):self.assertEqual(self.request()[1]['model'],'audit.gguf')
    def test_wrong_key_denied(self):self.assertEqual(self.request(key='invalid')[0],403)
    def test_wrong_origin_denied(self):self.assertEqual(self.request(origin='https://untrusted.invalid')[0],403)
    def test_missing_fields_rejected(self):self.assertEqual(self.request('/run','POST',payload={})[0],400)
    def test_model_mismatch_rejected(self):
        p=dict(model='other.gguf',role='Reviewer',instructions='Cite sources',task='Review',context='')
        self.assertEqual(self.request('/run','POST',payload=p)[0],409)
    def test_reviewed_context_is_never_silently_cut(self):
        payload=dict(model='audit.gguf',role='Reviewer',instructions='Compare',task='Question',context='測'*1500,preserve_context=True)
        status,body=self.request('/run','POST',payload=payload)
        self.assertEqual(status,400)
        self.assertIn('passages',body['error'])

    def test_a_cut_context_is_reported(self):
        p=dict(model='audit.gguf',role='Reviewer',instructions='Cite sources',task='Review',context='a'*9000)
        status,body=self.request('/run','POST',payload=p)
        self.assertEqual((status,body['context_total']),(200,9000));self.assertTrue(0<body['context_read']<9000)
        p['context']='short'
        self.assertNotIn('context_read',self.request('/run','POST',payload=p)[1])
    def test_success_uses_cli_output(self):
        p=dict(model='audit.gguf',role='Reviewer',instructions='Cite sources',task='Review',context='')
        self.assertEqual(self.request('/run','POST',payload=p),(200,{'output':'fixture response'}))
    def run_task(self,task):
        return self.request('/run','POST',payload=dict(model='audit.gguf',role='Reviewer',instructions='Cite',task=task,context=''))
    def test_out_of_memory_is_named_with_what_to_do(self):
        status,body=self.run_task('FAIL:oom')
        self.assertEqual(status,502);self.assertIn('ran out of memory',body['error'])
    def test_an_unsupported_model_is_named(self):
        status,body=self.run_task('FAIL:arch')
        self.assertEqual(status,502);self.assertIn('unsupported',body['error'])
    def test_a_crash_with_nothing_said_still_answers_with_a_sentence(self):
        status,body=self.run_task('FAIL:crash')
        self.assertEqual(status,502);self.assertIn('could not load or run',body['error'])
    def test_no_generated_text_is_an_error_not_an_empty_answer(self):
        status,body=self.run_task('FAIL:empty')
        self.assertEqual(status,502);self.assertIn('no generated text',body['error'])
    def test_after_a_failure_the_next_run_works(self):
        self.run_task('FAIL:crash')
        self.assertEqual(self.run_task('Review'),(200,{'output':'fixture response'}))
if __name__=='__main__':unittest.main()
