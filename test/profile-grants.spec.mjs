import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {describe,it,expect} from 'vitest';
import {createProfileGrants} from '../src/profile-grants.mjs';
describe('native Auth profile grants',()=>{
 it('requires literal grants, verified identity, expiry and revocation; never inherits wildcard authority',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'auth-profile-grants-'));
 try{
 let clock=new Date('2026-12-12T00:00:00Z');const p=createProfileGrants({brainDir:root,now:()=>clock});
 const profile='local:dashboard',scope='accounting-synthetic:ledger',expiresAt='2026-12-13T00:00:00Z';
 const auth={type:'dashboard_session',profile_principal:profile,scopes:['*']};
 expect(p.authority(auth).scopes).toEqual([]);
 expect(()=>p.authority({type:'dashboard_session',local:true,profile_principal:profile})).toThrow();
 expect(()=>p.authority({type:'pat',profile_principal:profile})).toThrow();
 expect(()=>p.change({profile,scope:'accounting-synthetic:*',action:'grant',expiresAt})).toThrow();
 p.change({profile,scope,action:'grant',expiresAt});
 expect(p.authority(auth).allows(scope)).toBe(true);
 expect(p.authority(auth).allows('accounting-other:ledger')).toBe(false);
 expect(p.authority({...auth,profile_principal:'google:'+'1'.repeat(64)}).scopes).toEqual([]);
 const device={type:'pat',id:'key',device_id:'device',profile_principal:profile};
 expect(()=>p.authority(device,{loadKeys:()=>[],keyHasScope:()=>true})).toThrow();
 expect(p.authority(device,{loadKeys:()=>[{id:'key',device_id:'device'}],keyHasScope:()=>true}).allows(scope)).toBe(true);
 p.change({profile,scope,action:'revoke'});expect(p.authority(auth).scopes).toEqual([]);
 p.change({profile,scope,action:'grant',expiresAt});clock=new Date('2026-12-14T00:00:00Z');expect(p.list(profile)).toEqual([]);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
 });
});
