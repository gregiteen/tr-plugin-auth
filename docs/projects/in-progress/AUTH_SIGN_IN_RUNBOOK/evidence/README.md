# Auth sign-in and rotation rehearsal evidence

Run on the connected Mac from the Auth owner checkout.

```sh
sh docs/projects/in-progress/AUTH_SIGN_IN_RUNBOOK/evidence/rehearse.sh
```

The inherited environment is cleared, the Keychain and launchd fallback are disabled, Vitest creates disposable brain fixtures, and Google transport is mocked. The rekey fixture validates newly encrypted synthetic records and rejects the retired synthetic master password. It checks that a mismatched carrier aborts before mutation. The origin fixture checks scheme, host and port boundaries, as well as Auth decryption failure. No live account, policy, or carrier was touched.

| Fixture | Pass |
| --- | ---: |
| `test/configuration-connection.spec.mjs` | 17 |
| `test/google-oauth.spec.mjs` | 9 |
| `test/secrets-rekey.spec.mjs` | 5 |

![Mac terminal output showing 31 passing Auth connection, mocked Google OAuth, and synthetic master-password rotation tests](auth-fixtures.png)

[Operator runbook](../../../../AUTH_SIGN_IN_RUNBOOK.md)
