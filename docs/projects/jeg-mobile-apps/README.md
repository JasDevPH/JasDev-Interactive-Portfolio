# JEG Employee & Kiosk Apps

**Two React Native apps for JEG Ventures Corporation's payroll platform.** The employee app turns
each phone into a signed, short-lived attendance badge (it works offline) and gives crews their
payslips and leave. The kiosk app runs on a phone or tablet at each branch and scans those badges to record
time in, breaks and time out. Both feed the [JEG Payroll & Attendance](../payroll-attendance-system/README.md)
web platform.

|         |                                                                                           |
| ------- | ----------------------------------------------------------------------------------------- |
| Live    | Internal apps (EAS internal distribution); no public store listing                        |
| Type    | Mobile apps (Expo / React Native), 2025                                                   |
| Role    | Mobile & full-stack developer                                                             |
| Source  | `C:\Users\JAY\jeg-mobile-app` (`jeg-employee-app/`, `jeg-kiosk-app/`)                     |
| Backend | JEG payroll platform API (`jeg-ventures-corporation.vercel.app`), shared with the web app |

## The problem

A multi-branch food-kiosk business needs reliable time records from crews at many small stalls,
often with weak mobile data. Paper logs and shared PINs invite buddy punching, and a static QR code
can simply be photographed and reused by someone else.

## What it does

- **Employee app**
  - Sign in with an employee ID or email. The account is **bound to one registered device**; a
    different phone is refused until an admin resets the binding. Password reset also verifies the
    device.
  - **Quick actions:** Time In, Break In, Break Out and Time Out, each showing a signed QR code
    with a 30-second countdown. A status line shows whether the signing keys are synced
    ("Ready • Offline capable").
  - **Payslips:** net, gross and deductions per cut-off, a breakdown (basic pay, allowances, SSS,
    PhilHealth, Pag-IBIG, unpaid leave, other deductions) and the official PDF, downloaded and
    shared from the phone.
  - **Leaves:** the service-incentive leave balance, used, unpaid and other days, request history
    with status, and a request form (vacation, sick, unpaid, other).
  - **Profile:** employee details, password change and sign-out.
- **Kiosk app**
  - **Manager setup:** a store manager, HR, CEO or admin signs in; a store manager can only bind
    the device to their own branch. The kiosk then works with its own scoped token.
  - **Scanner:** a full-screen camera scanner with the branch name and date. Each scan shows the
    employee, the action and the result, vibrates, and resets for the next person after 5 seconds.
  - **Offline queue:** if the network drops, scans are stored on the device and synced later.

## Tech stack

| Layer      | Technology                                                                   | Why                                                             |
| ---------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Apps       | React Native 0.81, Expo SDK 54, TypeScript, React 19                         | One codebase per app; native camera, crypto and keychain access |
| Navigation | React Navigation (bottom tabs and stack)                                     | Tabbed employee app; setup-then-scanner kiosk flow              |
| QR         | react-native-qrcode-svg (employee), expo-camera scanning (kiosk)             | Generate and read the attendance codes                          |
| Security   | expo-crypto (SHA-256, random nonces), expo-secure-store, expo-screen-capture | Signed codes, secrets in the OS keychain, screenshots blocked   |
| Device     | expo-device                                                                  | Device information for binding                                  |
| Offline    | AsyncStorage                                                                 | Synced signing keys on the phone; queued kiosk scans            |
| Files      | expo-file-system, expo-sharing                                               | Download and share payslip PDFs                                 |
| Backend    | JEG payroll platform API (Next.js, PostgreSQL)                               | Same data and rules as the web platform                         |
| Delivery   | EAS Build (internal distribution)                                            | Installable builds for the company's devices                    |

## How it is built

```
Employee phone (online once an hour)          Branch device (kiosk)
  GET /api/qr/keys  -> hourly signing keys       manager login -> POST /api/kiosk/setup -> kiosk token
  stored on the phone                             camera scan of the employee's QR
  Time In tap -> build payload -> SHA-256 sign    POST /api/attendance/scan (kiosk token)
  -> QR (30 s)                                    -> employee + action confirmed; offline -> queue
```

- **Signed, offline QR codes.** While online, the phone syncs the employee's signing keys, each
  valid for a time window. To clock in, it builds a payload (employee, device key, action,
  timestamp, random 8-byte nonce, 30-second expiry), signs it with SHA-256 over the current
  window's key plus the payload, and shows it as a QR code, with no network needed. The server can
  check the signature, the device, the expiry and that the nonce is unused.
- **Anti-sharing.** Codes are bound to the registered device and expire in 30 seconds, and the
  employee app blocks screenshots and screen recording while a code is on screen.
- **Secrets in the keychain.** The session token and device key are kept in the OS secure store,
  not in plain storage.
- **Least privilege at the kiosk.** Only manager-level roles can set up a kiosk; after setup the
  device authenticates with its own kiosk token, so no person's session stays on a shared device.

## Screenshots

There is no public demo, and both apps talk to the production JEG system, so the screenshots were
**not** taken from production. Each app was copied, built for the web with Expo, and run in a test
browser where **every request to the JEG API was answered with fictional demo data** (employee
"Maria Santos", manager "Ana Reyes", "Demo Branch"); requests to anything else on that host were
blocked. For the scan screen, the browser's fake camera showed a fictional employee QR code and the
kiosk's own scanner decoded it. Two small web-only stand-ins were used in the copy, because
browsers have no OS keychain or screenshot blocking: secure storage backed by `localStorage`, and a
no-op screen-capture module. The real apps were not modified.

Screens were captured at 440x956 (a large phone, like the iPhone 16 Pro Max frame in Figma) at 3x
density. On the website each screen is shown in a phone frame on a 16:10 slide; the phone version
of each screenshot is the raw screen.

| Slide (website)                                                                      | Screen                                           |
| ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| ![Signed QR](../../../apps/web/public/projects/jeg-mobile-apps/attendance-qr.jpg)    | ![Signed QR screen](attendance-qr-screen.jpg)    |
| ![Scan recorded](../../../apps/web/public/projects/jeg-mobile-apps/scan-success.jpg) | ![Scan recorded screen](scan-success-screen.jpg) |
| ![Quick actions](../../../apps/web/public/projects/jeg-mobile-apps/attendance.jpg)   | ![Quick actions screen](attendance-screen.jpg)   |
| ![Kiosk scanner](../../../apps/web/public/projects/jeg-mobile-apps/scanner.jpg)      | ![Kiosk scanner screen](scanner-screen.jpg)      |
| ![Payslips](../../../apps/web/public/projects/jeg-mobile-apps/payslips.jpg)          | ![Payslips screen](payslips-screen.jpg)          |
| ![Leaves](../../../apps/web/public/projects/jeg-mobile-apps/leaves.jpg)              | ![Leaves screen](leaves-screen.jpg)              |
| ![Kiosk setup](../../../apps/web/public/projects/jeg-mobile-apps/branch-setup.jpg)   | ![Kiosk setup screen](branch-setup-screen.jpg)   |
| ![Sign-in](../../../apps/web/public/projects/jeg-mobile-apps/login.jpg)              | ![Sign-in screen](login-screen.jpg)              |

More screens: [profile](profile-screen.jpg), [kiosk manager sign-in](manager-login-screen.jpg).
