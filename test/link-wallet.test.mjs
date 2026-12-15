import test from 'node:test';
import assert from 'node:assert/strict';
import {linkStatus,linkConnect,linkDisconnect} from '../src/link-wallet.mjs';
const opts=fn=>({env:{},runner:async(bin,args)=>{assert.equal(bin,'link-cli');return {stdout:JSON.stringify(fn(args))};}});
test('Auth projects only Link grant state; native credentials and private fields are not returned',async()=>{
 const r=await linkStatus(opts(()=>[{authenticated:true,scope:'userinfo:read payment_methods.agentic',access_token:'secret',credentials_path:'secret'}]));
 assert.equal(r.paymentGrant,'verified');assert.equal(r.purchaseAuthorized,false);assert.ok(!JSON.stringify(r).includes('secret'));
 assert.equal((await linkStatus({env:{LINK_ACCESS_TOKEN:'secret'},runner:()=>assert.fail()})).error,'ambient_token_not_allowed');
});
test('connect will not overwrite connected or pending authorization',async()=>{
 for(const row of [{authenticated:true,scope:'payment_methods.agentic'},{authenticated:false,pending:true}]){
  let calls=0;const r=await linkConnect(opts(args=>{calls++;assert.deepEqual(args,['auth','status','--format','json']);return [row];}));
  assert.equal(r.enrollmentStarted,false);assert.equal(calls,1);
 }
});
test('new enrollment uses least privilege and verifies exact Link URL before returning pairing phrase',async()=>{
 const r=await linkConnect(opts(args=>{
  if(args[1]==='status')return [{authenticated:false}];
  assert.deepEqual(args,['auth','login','--client-name','Total Recall Payments','--no-financial-insights','--format','json']);
  return [{phrase:'one-two-three-four',verification_url:'https://app.link.com/device/setup?code=one-two-three-four',token:'secret'}];
 }));
 assert.equal(r.enrollmentStarted,true);assert.ok(!JSON.stringify(r).includes('secret'));
 const bad=await linkConnect(opts(args=>args[1]==='status'?[{authenticated:false}]:[{phrase:'one-two-three-four',verification_url:'https://evil.test/device/setup?code=one-two-three-four'}]));
 assert.equal(bad.ok,false);
});
test('disconnect verifies local session clearing without claiming remote revocation',async()=>{
 let active=true;
 const r=await linkDisconnect(opts(args=>{if(args[1]==='logout'){active=false;return [{}];}return [{authenticated:active,scope:'payment_methods.agentic'}];}));
 assert.equal(r.localSessionCleared,true);assert.equal(r.remoteRevocationVerified,false);
 const failed=await linkDisconnect(opts(()=>[{authenticated:true,scope:'payment_methods.agentic'}]));
 assert.equal(failed.ok,false);
});

test("native comma-delimited scopes verify only exact payment grant",async()=>{for(const [scope,expected] of [["userinfo:read,payment_methods.agentic","verified"],["userinfo:read, payment_methods.agentic","verified"],["userinfo:read,payment_methods.agentic.invalid","missing"]]){const r=await linkStatus(opts(()=>[{authenticated:true,scope}]));assert.equal(r.paymentGrant,expected);assert.equal(r.purchaseAuthorized,false);}});
