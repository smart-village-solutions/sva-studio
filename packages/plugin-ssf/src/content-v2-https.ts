import { z } from 'zod';

// Check the original authority before URL normalization can discard empty userinfo.
const absoluteHttpsUrl = /^https:\/\/[^/?#@\s\\]+(?:[/?#][^\s\\]*)?(?![\s\S])/iu;

export const ssfHttpsUrlSchema = z.string().max(2048).regex(absoluteHttpsUrl).url();
