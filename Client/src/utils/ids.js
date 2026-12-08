// The API sometimes returns a reference as a plain id string and sometimes as a
// populated object ({ _id, name, ... }). This reads the id from either.
//
// Note the current user is the exception: GET /api/auth/me returns it as `id`
// (`_id`), matching other Mongo-backed resource responses.
// Mixing the two up silently compares undefined with undefined.

export const idOf = (value) => (value && typeof value === 'object' ? value._id : value) ?? '';
