// jsdom has no TextEncoder, which the shared limits use when they load.
import { TextDecoder, TextEncoder } from 'node:util';

Object.assign(globalThis, { TextEncoder, TextDecoder });
