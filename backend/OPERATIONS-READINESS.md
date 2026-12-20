# Operations readiness

## OTP delivery

`C2T_OTP_DELIVERY=local` works only with `NODE_ENV=development` and returns the test code in the response. Never use that profile with real people or expose it externally. For email delivery configure `C2T_OTP_DELIVERY=resend`, `C2T_RESEND_API_KEY`, and `C2T_OTP_FROM` with a verified sender. Missing configuration returns 503. Delivery failure invalidates the challenge and returns the same generic response as a successful request; an operational error without contact or code is logged. Provider errors and codes are not logged. Response timing may still disclose whether delivery was attempted, so this is not complete enumeration protection. Configure secrets through the deployment secret manager. No provider request was sent during development or testing. Provider account, sender verification, deliverability, throttling, monitoring, and incident procedures remain to be validated before production.

The OTP digest secret is process-local: outstanding codes stop working after restart and are not shared across instances. Run a single instance until shared challenge key management and multi-instance behavior are designed and verified. The API currently listens on loopback; external access requires an explicitly configured and secured proxy. Email OTP alone is not an assurance of high-assurance identity or phishing resistance.

## SQLite snapshot and restore

`python3 scripts/sqlite-snapshot.py SOURCE DESTINATION` uses SQLite's online backup API and checks integrity before and after. The destination must not exist; it is created with restrictive permissions. Use the same command on a snapshot to restore into a **new** file. Do not replace a running database or copy just the main file while SQLite is running. Stop the application and follow a separately approved cutover procedure before pointing it to a restored database. Store snapshots encrypted with restricted access and test restoration regularly. Integrity checks do not prove the application data is correct; verify the restored workflows and retention separately.
