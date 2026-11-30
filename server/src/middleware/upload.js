// Receives one uploaded picture in the form field "image" (multipart/form-data).
// It is kept in memory (max 2 MB) and never written to disk as it came: utils/images.js
// checks it and saves only the re-encoded copy.
import multer from 'multer';
import { AppError } from '../utils/appError.js';
import { MAX_IMAGE_BYTES } from '../utils/images.js';

const receive = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0 },
}).single('image');

const MESSAGES = {
  LIMIT_FILE_SIZE: 'The picture must be 2 MB or smaller',
  LIMIT_FILE_COUNT: 'Send one picture at a time',
  LIMIT_UNEXPECTED_FILE: 'Send the picture in the form field "image"',
  LIMIT_FIELD_COUNT: 'Send only the picture',
};

export function uploadImage(req, res, next) {
  receive(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      return next(
        new AppError(422, 'ERR_VALIDATION', MESSAGES[err.code] ?? err.message, { field: 'image' })
      );
    }
    if (err) return next(err);
    if (!req.file) {
      return next(new AppError(422, 'ERR_VALIDATION', 'Choose a picture', { field: 'image' }));
    }
    return next();
  });
}
