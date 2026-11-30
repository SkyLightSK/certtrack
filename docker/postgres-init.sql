-- Separate databases for the API tests and the end-to-end tests,
-- so running them never touches the data you click around in.
CREATE DATABASE certtrack_test OWNER certtrack;
CREATE DATABASE certtrack_e2e OWNER certtrack;
