import pkg from "pg";
const { Pool } = pkg;

const pool = new Pool({
  user: "postgres",
  host: "localhost",
  database: "bnpl",
  password: "root",
  port: 5432,
});

// Pool connect console is in server

export default pool;