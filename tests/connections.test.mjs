/* The MCP library, model providers and the assistant: what is wired, and what must never leak. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const [runner,execution,research,main,workflows]=await Promise.all(['public/agenetic-runner.py','public/execution.js','public/research.js','desktop/main.cjs','public/workflows.js'].map(read));

test('the desktop app can reach the MCP and connection routes',()=>{
 assert.match(main,/\['\/mcp', \d+\]/);assert.match(main,/\['\/connections', \d+\]/);
 assert.match(runner,/if self\.path == '\/connections':/);
 assert.match(execution,/window\.ageneticDesktop\?\.modelRequest/);
});
test('a server must be in the library before it is contacted, and its token rides only as a bearer header',()=>{
 assert.match(runner,/endpoint not in allowed_endpoints/);
 assert.match(runner,/list\(args\.mcp_endpoint\)\+connections\.endpoints\(\)/);
 assert.match(runner,/headers=\{'Authorization':'Bearer '\+token\} if token else None/);
 assert.match(runner,/follow_redirects=False/);
});
test('tokens and keys go to the OS credential store and are never returned or written to disk',()=>{
 const cls=runner.slice(runner.indexOf('class Connections:'),runner.indexOf('PROVIDER_MODEL='));
 assert.match(cls,/set_password\('agenetic','mcp:'/);assert.match(cls,/set_password\('agenetic','provider:'/);
 const pub=cls.slice(cls.indexOf('def public'),cls.indexOf('def handle'));
 assert.ok(!/secret\([^)]*\)\s*[,}\]]/.test(pub.replace(/bool\([^\n]*?\)\)/g,'')),'public() reports only whether a secret exists');
 assert.match(cls,/json\.dumps\(\{'servers':self\.servers\}/);assert.ok(!/'token':token|'key':key/.test(cls));
});
test('the library is preloaded with GitHub and Obsidian at their documented endpoints',()=>{
 assert.match(execution,/https:\/\/api\.githubcopilot\.com\/mcp\//);
 assert.match(execution,/http:\/\/127\.0\.0\.1:27123\/mcp\//);
 assert.match(execution,/@modelcontextprotocol\/server-filesystem/);
});
test('a provider model says the task leaves the device before the first run',()=>{
 assert.match(research,/providerConsent/);assert.match(research,/leave this device/);
 assert.match(research,/provider: cloud\.provider/);
 assert.match(runner,/anthropic-version/);assert.match(runner,/max_completion_tokens/);
 assert.ok(!research.includes('Excerpts stay on this device and are sent only to your local runner'));
});
test('provider model names are listed live, not shipped in the app',()=>{
 assert.match(runner,/\/v1\/models/);
 assert.ok(!/claude-(opus|sonnet|haiku)|gpt-\d/i.test(execution+research));
});
test('the assistant is the glass launcher with a command field',()=>{
 assert.match(research,/class="research-launch" data-research-toggle aria-expanded/);
 assert.match(research,/data-ask-input/);assert.match(research,/e\.key==='\/'/);
});
test('reviewing a workflow reads the originals together, not one after another',()=>{
 assert.match(workflows,/const originals=new Map\(await Promise\.all/);
});
