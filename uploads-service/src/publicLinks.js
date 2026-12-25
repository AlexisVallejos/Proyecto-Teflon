import jwt from 'jsonwebtoken';
import mime from 'mime-types';
import { config } from './config.js';
import { HttpError } from './errors.js';

export const createPublicFileToken = ({ username, filename, ttlSeconds = config.publicLinkTtlSeconds }) =>
  jwt.sign(
    {
      typ: 'public-file',
      username,
      filename,
    },
    config.publicUrlSecret,
    { expiresIn: Number(ttlSeconds) || config.publicLinkTtlSeconds }
  );

// Las tiendas guardan este enlace como logo, foto de producto o portada, asi que una imagen o un video no
// puede dejar de verse a los 7 dias. Siguen venciendo los documentos y lo compartido por menos tiempo.
const isPermanentMedia = ({ filename, iat, exp }) =>
  /^(image|video)\//.test(mime.lookup(filename) || '') && exp - iat >= config.publicLinkTtlSeconds;

export const verifyPublicFileToken = (token) => {
  try {
    const payload = jwt.verify(token, config.publicUrlSecret, { ignoreExpiration: true });
    if (payload?.typ !== 'public-file' || !payload?.username || !payload?.filename) {
      throw new Error('invalid_payload');
    }
    if (!isPermanentMedia(payload) && !(payload.exp > Date.now() / 1000)) {
      throw new Error('expired');
    }
    return payload;
  } catch {
    throw new HttpError(401, 'invalid_public_token');
  }
};

