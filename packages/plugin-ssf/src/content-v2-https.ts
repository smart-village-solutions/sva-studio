import { z } from 'zod';

// Check the original authority before URL normalization can discard empty userinfo.
const absoluteHttpsUrl = /^https:\/\/[^/?#@\s\\]+(?:[/?#][^\s\\]*)?$/iu;

export const ssfHttpsUrlSchema = z.string().max(2048).regex(absoluteHttpsUrl).url();
