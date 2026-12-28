// Problems the person can act on. `code` decides what the screen offers, `message` is shown as it is.
export class AppError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
export const NO_KEY = () => new AppError('no_key', 'Connect an AI key first. Without one, bills can’t be read.');
