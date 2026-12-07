// Originals remain capped at 10 MiB and decode remains capped at 25M pixels.
// A lossless RGBA PNG can exceed its camera JPEG by many times. This bound
// accommodates 25M * 4 raw bytes plus PNG overhead without downscaling pixels.
export const ORIGINAL_PHOTO_BYTES=10*1024*1024;
export const WORKING_PHOTO_BYTES=110*1024*1024;
export const PRIVATE_FILE_BYTES=WORKING_PHOTO_BYTES;
export const PHOTO_BATCH_BYTES=128*1024*1024;
