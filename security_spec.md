# Sanetti Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Only the verified store admin (`sidiqovismoil202@gmail.com` with `email_verified == true`) may create, edit, or delete products and product images.
2. Product categories are strictly limited to `'koylak'` and `'kurtka'`.
3. Only the verified store admin may update `storeSettings/payment` (card number, card holder, bank name).
4. Public shoppers can read products, product images, and `storeSettings/payment` (single doc `get`), but NEVER list or read orders or receipts.
5. An order (`orders/{orderId}`) cannot be created without an accompanying payment receipt (`receipts/{orderId}`) written in the same atomic batch (`existsAfter`).
6. Orders created by customers MUST start with `orderStatus == 'yangi'`, `paymentStatus == 'tekshirilmoqda'`, `hasReceipt == true`, `stockDeducted == false`, and `createdAt == request.time`.
7. Receipt images (`receipts/{orderId}`) are strictly readable only by the verified admin.
8. Orders never ask for or store customer card numbers, expiry dates, CVV, or SMS codes.
9. Document IDs must match `^[a-zA-Z0-9_\-]+$` and stay within 128 characters.
10. String lengths, numeric bounds, array sizes, and allowed keys are strictly enforced on every create and update.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Spoof**: Token `{ email: 'sidiqovismoil202@gmail.com', email_verified: false }` attempts to update `storeSettings/payment`.
2. **Customer Card Tampering**: Regular signed-in shopper attempts to update `storeSettings/payment.cardNumber`.
3. **Order Listing Leak**: Anonymous or non-admin user attempts `list` on `/orders`.
4. **Receipt Snooping**: Anonymous or non-admin user attempts `get` on `/receipts/order_123`.
5. **Order Without Receipt**: Guest creates `/orders/order_no_receipt` without creating `/receipts/order_no_receipt` in the same batch.
6. **Payment Status Shortcutting**: Guest creates `/orders/order_paid` with `paymentStatus: 'tolandi'` instead of `'tekshirilmoqda'`.
7. **Order Status Shortcutting**: Guest creates `/orders/order_done` with `orderStatus: 'yetkazildi'`.
8. **Shadow Field Injection**: Guest creates `/orders/order_ghost` containing extra field `isAdmin: true` or `customerCardNumber: '8600...'`.
9. **Wrong Category Product**: Admin attempts to create product with `category: 'shim'` (must only be `'koylak'` or `'kurtka'`).
10. **Invalid Phone Format**: Guest creates order with `customerPhone: '901234567'` (missing `+998`).
11. **Oversized Receipt / ID Poisoning**: Guest creates `/orders/AAAA...` (1500 chars) or receipt `imageData` > 450000 bytes.
12. **Client Timestamp Forgery**: Guest creates order with `createdAt` set to a past client timestamp instead of `request.time`.
