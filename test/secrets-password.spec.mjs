import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { secretsPassword, readTrEnvFilePassword, readTrLaunchAgentPassword } from '../src/secrets-store.mjs';

const noFile = () => null;

describe('private launchd carrier for noninteractive agents',()=>{
  it('reads only an existing private owned regular file and never puts the value in argv',()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'auth-launch-carrier-'));
    const file=path.join(dir,'brain.plist');fs.writeFileSync(file,'fixture',{mode:0o600});
    const exec=vi.fn(()=>({status:0,stdout:'private-fixture\n'}));
    const options={platform:'darwin',exec},env={TR_SECRETS_LAUNCH_AGENT:file};
    try{
      expect(readTrLaunchAgentPassword(env,options)).toBe('private-fixture');
      expect(JSON.stringify(exec.mock.calls)).not.toContain('private-fixture');
      fs.chmodSync(file,0o644);expect(readTrLaunchAgentPassword(env,options)).toBeNull();fs.chmodSync(file,0o600);
      fs.chmodSync(dir,0o777);expect(readTrLaunchAgentPassword(env,options)).toBeNull();fs.chmodSync(dir,0o700);
      const link=path.join(dir,'link');fs.symlinkSync(file,link);expect(readTrLaunchAgentPassword({TR_SECRETS_LAUNCH_AGENT:link},options)).toBeNull();
      expect(readTrLaunchAgentPassword({...env,TR_SECRETS_NO_HOST_CARRIER:'1'},options)).toBeNull();
      expect(readTrLaunchAgentPassword(env,{...options,platform:'linux'})).toBeNull();
    }finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  it('uses the launchd carrier only after existing carriers and propagates unlock absence',()=>{
    const readLaunchAgent=vi.fn(()=> 'private-fixture');
    expect(secretsPassword({env:{},readKeychain:noFile,readEnvFile:noFile,readLaunchAgent})).toBe('private-fixture');
    expect(secretsPassword({env:{TR_SECRETS_PASSWORD:'preferred'},readLaunchAgent})).toBe('preferred');
    expect(readLaunchAgent).toHaveBeenCalledTimes(1);
  });
});

// The store opens with the environment's password when there is one, and only
// falls back to the Keychain entry `secret rekey` maintains when there is not.
describe('secretsPassword', () => {
  it('prefers TR_SECRETS_PASSWORD, then TR_MASTER_PASSWORD, without touching the Keychain', () => {
    const readKeychain = vi.fn(() => 'from-keychain');
    expect(secretsPassword({ env: { TR_SECRETS_PASSWORD: 'a', TR_MASTER_PASSWORD: 'b' }, readKeychain, readEnvFile: noFile })).toBe('a');
    expect(secretsPassword({ env: { TR_MASTER_PASSWORD: 'b' }, readKeychain, readEnvFile: noFile })).toBe('b');
    expect(readKeychain).not.toHaveBeenCalled();
  });

  it('falls back to the Keychain when the environment has no password', () => {
    expect(secretsPassword({ env: {}, readKeychain: () => 'from-keychain', readEnvFile: noFile })).toBe('from-keychain');
  });

  it('returns null when neither has one', () => {
    expect(secretsPassword({ env: {}, readKeychain: () => null, readEnvFile: noFile })).toBeNull();
  });

  it('TR_SECRETS_NO_KEYCHAIN=1 disables the fallback', () => {
    const readKeychain = vi.fn(() => 'from-keychain');
    expect(secretsPassword({ env: { TR_SECRETS_NO_KEYCHAIN: '1' }, readKeychain, readEnvFile: noFile })).toBeNull();
    expect(readKeychain).not.toHaveBeenCalled();
  });
});

describe('secretsPassword env-file fallback', () => {
  it('uses the env file only when the environment and the Keychain have nothing', () => {
    const readEnvFile = vi.fn(() => 'from-file');
    expect(secretsPassword({ env: { TR_SECRETS_PASSWORD: 'a' }, readKeychain: () => 'k', readEnvFile })).toBe('a');
    expect(secretsPassword({ env: {}, readKeychain: () => 'k', readEnvFile })).toBe('k');
    expect(readEnvFile).not.toHaveBeenCalled();
    expect(secretsPassword({ env: {}, readKeychain: () => null, readEnvFile })).toBe('from-file');
  });

  it('still reads the env file when the Keychain fallback is disabled', () => {
    expect(secretsPassword({ env: { TR_SECRETS_NO_KEYCHAIN: '1' }, readKeychain: () => 'k', readEnvFile: () => 'from-file' })).toBe('from-file');
  });
});

describe('readTrEnvFilePassword', () => {
  const withFile = (content, mode) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tr-env-'));
    const file = path.join(dir, 'tr.env');
    fs.writeFileSync(file, content);
    fs.chmodSync(file, mode);
    return { file, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
  };

  it.each([
    ["export TR_SECRETS_PASSWORD='quoted value'\n", 'quoted value'],
    ['TR_SECRETS_PASSWORD="double"\n', 'double'],
    ['# comment\nOTHER=1\nTR_SECRETS_PASSWORD=plain\n', 'plain'],
  ])('parses %j', (content, expected) => {
    const { file, cleanup } = withFile(content, 0o600);
    try {
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBe(expected);
    } finally {
      cleanup();
    }
  });

  it('ignores a file other users can read', () => {
    const { file, cleanup } = withFile('TR_SECRETS_PASSWORD=leaky\n', 0o644);
    try {
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('ignores a symlink, even to a private file', () => {
    const { file, cleanup } = withFile('TR_SECRETS_PASSWORD=target\n', 0o600);
    const link = `${file}.link`;
    try {
      fs.symlinkSync(file, link);
      expect(readTrEnvFilePassword({ TR_ENV_FILE: link })).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('ignores a file in a directory others can write to', () => {
    const { file, cleanup } = withFile('TR_SECRETS_PASSWORD=swappable\n', 0o600);
    try {
      fs.chmodSync(path.dirname(file), 0o777);
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBeNull();
    } finally {
      cleanup();
    }
  });

  it('returns null for a missing file or one without the key', () => {
    expect(readTrEnvFilePassword({ TR_ENV_FILE: path.join(os.tmpdir(), 'tr-env-does-not-exist') })).toBeNull();
    const { file, cleanup } = withFile('OTHER=1\n', 0o600);
    try {
      expect(readTrEnvFilePassword({ TR_ENV_FILE: file })).toBeNull();
    } finally {
      cleanup();
    }
  });
});
