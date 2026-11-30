import { z } from 'zod';

// zod checks whether `new Function` works so it can compile faster parsers. Our CSP
// doesn't allow eval, so all that check does is log a CSP error. It runs as soon as a
// schema is created, which is why main.tsx imports this file before anything else.
z.config({ jitless: true });
