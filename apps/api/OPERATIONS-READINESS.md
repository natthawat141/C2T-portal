# Operations readiness

## OTP delivery

The production PostgreSQL Portal uses [Supabase Auth and a dedicated SMTP sender](../../docs/AUTH.md). The rest of this document describes the isolated SQLite app. Local delivery returns a test code with `NODE_ENV=development` and `C2T_OTP_DELIVERY=local`. Keep that profile on loopback with synthetic records only.

The OTP digest secret is process-local: outstanding codes stop working after restart and are not shared across instances. Run a single instance until shared challenge key management and multi-instance behavior are designed and verified. The API currently listens on loopback; external access requires an explicitly configured and secured proxy. Email OTP alone is not an assurance of high-assurance identity or phishing resistance.

## SQLite snapshot and restore

`python3 scripts/sqlite-snapshot.py SOURCE DESTINATION` uses SQLite's online backup API and checks integrity before and after. The destination must not exist; it is created with restrictive permissions. Use the same command on a snapshot to restore into a **new** file. Do not replace a running database or copy just the main file while SQLite is running. Stop the application and follow a separately approved cutover procedure before pointing it to a restored database. Store snapshots encrypted with restricted access and test restoration regularly. Integrity checks do not prove the application data is correct; verify the restored workflows and retention separately.
