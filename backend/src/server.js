require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
if (!process.env.JWT_SECRET) { console.error('JWT_SECRET is not set'); process.exit(1); }
connectDB().then(() => app.listen(process.env.PORT || 5000, () => console.log('STGS API on :' + (process.env.PORT || 5000))))
  .catch(e => { console.error(e.message); process.exit(1); });
