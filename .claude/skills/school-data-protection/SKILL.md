---
name: school-data-protection
description: "Protecting student, guardian, grade, finance and attendance data: RBAC, least privilege, audit logging, retention and privacy. Use when work involves authentication, roles, permissions, personal data, exports, logs, files or payments."
---

# School data protection

Use together with `owasp-security` (generic vulnerability review) and `nestjs-auth`.

## Classification

| Data | Handling |
|---|---|
| Student identity, children's data, health notes | Highest. Collect only what is needed, restrict and audit reads of sensitive fields |
| Guardian contacts and relationships | High. A wrong guardian link exposes a child |
| Grades and report cards | High integrity. Keep change history; publishing and edits after publishing are audited |
| Finance (bills, payments) | High integrity. Append-only ledger style, corrections as new entries, no floats |
| Attendance and RFID events | High. Reveals a child's location over time |

Indonesia's Personal Data Protection Law (UU 27/2022) treats children's data as specific personal data. Confirm obligations (consent, retention, breach notice, hosting) with a qualified adviser; this file is not legal advice.

## RBAC and least privilege

- Candidate roles: platform operator, school admin, principal, teacher, homeroom teacher, finance staff, student, guardian, device.
- Permissions are checked server-side per action and per record scope: a teacher sees their classes, a guardian sees their own children.
- Deny by default. Role changes take effect immediately and are audited.
- Require MFA for platform and school administrators and finance staff.

## Audit log

Record: sign-in success and failure, password and MFA changes, role and membership changes, grade edits, payment and refund actions, exports and bulk downloads, access to sensitive fields, impersonation or support access, device registration.

Fields: time, school, actor, action, target type and ID, result, request ID, source IP. No passwords, tokens or full personal records. The application role can insert and read but not update or delete audit rows. Define retention.

## Always

- Secrets only in the host's secret store or ignored `.env` files.
- No real student data in development, tests, logs, screenshots, prompts or third-party tools. Use synthetic data.
- Encrypted transport; encrypted backups; test restores.
- Uploads: validate type and size, store outside the web root, serve through authorized short-lived links.
- Spreadsheet exports must neutralize formula injection.
- Sending data to any new third party needs team approval.
