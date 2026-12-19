# Security Spec — Catatan Ruang

## 1. Data Invariants
1. Hanya artikel dengan `status == 'published'` yang dapat dibaca publik (`get`/`list`). Artikel `draft` hanya dapat dibaca oleh penulis (`authorId == request.auth.uid`) atau admin (`lorinelam99@gmail.com` terverifikasi).
2. Pembuatan, pengubahan isi, dan penghapusan artikel hanya diizinkan untuk pengguna terverifikasi yang menjadi `authorId` atau admin.
3. Field `authorId` dan `createdAt` tidak dapat diubah setelah dibuat; `updatedAt` harus sama dengan `request.time`.
4. Komentar pada `/posts/{postId}/comments/{commentId}` hanya dapat dibuat pada artikel induk yang ada dan berstatus `published`, dengan `authorId == request.auth.uid`.
5. `likesCount` pada artikel hanya dapat diperbarui oleh pengguna terverifikasi dengan perubahan tepat `+1` (disertai `existsAfter` pada `likes/{uid}`) atau `-1` (disertai `!existsAfter` pada `likes/{uid}`).
6. Semua PII (`email`) diisolasi di `/users/{userId}/private/info` dan `/subscribers/{userId}` — tidak dapat dibaca oleh pengguna lain selain pemilik atau admin.

## 2. Dirty Dozen Payloads (harus PERMISSION_DENIED)
1. **Unauthenticated post create**: Create `/posts/p1` tanpa auth.
2. **Identity spoofing post create**: User A membuat post dengan `authorId: "userB"`.
3. **Shadow field injection**: Create `/posts/p2` dengan field tambahan `isAdmin: true`.
4. **Oversized title/content poisoning**: Create `/posts/p3` dengan `title` sepanjang 500 karakter.
5. **Poisoned document ID**: Create `/posts/bad id with spaces!` atau ID > 128 karakter.
6. **Unauthorized draft read**: User B mencoba `get`/`list` artikel dengan `status: 'draft'` milik User A.
7. **Timestamp spoofing**: Create `/posts/p4` dengan `createdAt` statis dari klien, bukan `request.time`.
8. **Immutable field overwrite**: User A mengubah `authorId` atau `createdAt` pada update.
9. **Value poisoning on like**: User B mengubah `likesCount` dari `0` ke `999` dalam satu update.
10. **Orphan comment**: User B menulis komentar pada `postId` yang tidak ada atau masih `draft`.
11. **Email spoofing admin**: User dengan `email: "lorinelam99@gmail.com"` tetapi `email_verified: false` mencoba menghapus post User A.
12. **PII scrape**: User B mencoba `get`/`list` `/users/userA/private/info` atau `list` `/subscribers`.
