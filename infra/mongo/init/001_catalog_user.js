// Least-privilege MongoDB user for the catalog service. Runs once, on first init of the
// mongo_data volume, as the root user (mongosh). Credentials come from the container env.
//
// The catalog user can read/write only its own database (plus a *_test database used by the
// local test suite). It cannot list databases, read `admin`, or manage users/roles.
const appUser = process.env.MONGO_APP_USER;
const appPassword = process.env.MONGO_APP_PASSWORD;
const dbName = process.env.MONGO_DB || 'catalog';

if (!appUser || !appPassword) {
  throw new Error('MONGO_APP_USER and MONGO_APP_PASSWORD must be set');
}

db.getSiblingDB(dbName).createUser({
  user: appUser,
  pwd: appPassword,
  roles: [
    { role: 'readWrite', db: dbName },
    { role: 'readWrite', db: `${dbName}_test` },
  ],
});

print(`created least-privilege user ${appUser} on ${dbName}`);
