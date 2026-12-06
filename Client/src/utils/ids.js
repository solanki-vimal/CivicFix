// The API sometimes returns a reference as a plain id string and sometimes as a
// populated object ({ _id, name, ... }). This reads the id from either.
//
// Note the current user is the exception: GET /api/auth/me returns it as `id`
// (not `_id`), so code comparing against the logged-in user must use `user.id`.
// Mixing the two up silently compares undefined with undefined.

export const idOf = (value) => (value && typeof value === 'object' ? value._id : value) ?? '';
