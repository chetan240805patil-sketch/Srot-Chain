# Mobile Project: Srot Chain

Srot Chain is a role-based, blockchain-backed farm-to-factory traceability platform for a 7th-semester major project. The package name is `srot_chain`; UI text uses "Srot Chain", code and keys use `srot-chain`, and configuration uses the `SROT_` prefix. The retired project name must never appear.

## Roles and permissions
- farmer: confirm input receipt, create produce batches, see live status and payments, and raise disputes; cannot edit history.
- distributor: create, assign, and dispatch input batches; cannot edit after dispatch.
- transporter: scan pickup, transit, and delivery checkpoints and log GPS pings; cannot change quantity or contents.
- factory: receive and grade produce and record payment; cannot edit the farmer's original record.
- admin: approve registrations, view everything, and resolve disputes; admin can never edit or delete a ledger transaction.

No role may show edit or delete controls for batches, checkpoints, receipts, or payments. Fields lock after dispatch. Hide forbidden actions; do not merely disable them.

## Flows
A) Input: distributor creates a batch, assigns and dispatches it to a farmer, transporter records pickup and delivery, then farmer confirms receipt and enters received quantity.
B) Produce: farmer creates a batch with declared quantity and grade plus a QR code; transporter records pickup, transit, and delivery; factory records actual quantity and grade. If `|received - declared| / declared > 5%`, open a dispute automatically; otherwise create a pending payment. Factory marks it paid.
C) Dispute: farmer or factory raises a dispute; admin sees both sides beside the on-chain hashes and writes off-chain resolution notes. Original records remain untouched.

## Data and architecture
- Screens call repositories only, never network, mock database, or provider APIs directly.
- Use an abstract repository interface with mock and real implementations. Every method is async and returns the same shape in mock and real modes.
- Configuration uses `--dart-define`: `SROT_USE_MOCK`, `SROT_API_URL`, `SROT_MAP_TILE_URL`, and `SROT_MAP_API_KEY`. Values are not secrets; restrict map keys to the package name and signing certificate.
- Secure authentication tokens with flutter_secure_storage and restore sessions safely.

## UI, formatting, and accessibility
- Keep the existing design tokens, fonts Fraunces, Inter, and JetBrains Mono, and green/amber/blue/red/violet palette. Do not redesign.
- Support light and dark themes; persist the theme and default to system theme.
- Use ISO timestamps in storage, en-IN display formatting, and INR currency.
- Render loading, empty, and retryable error states on every screen.
- Safely render user text; never concatenate unescaped user content into HTML or use raw generated markup.
- Minimum 48dp touch targets, safe areas, text scaling to 200%, screen-reader labels, and orientation support.
- Respect reduced motion/disable animations and keep native scrolling accessible.

## Blockchain
Display `txHash`, `blockNumber`, `contractAddress`, `network = "Polygon Amoy"`, and `explorerUrl`. Mock mode uses deterministic fake hashes and visibly labels records "simulated".

## Code quality
Use small functions and widgets, comment only non-obvious logic, and leave no dead code. Run `flutter analyze` and `flutter test` before phase completion.
