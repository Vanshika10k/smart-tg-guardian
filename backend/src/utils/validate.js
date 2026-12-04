const { z } = require('zod');
module.exports = { oid: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id') };
