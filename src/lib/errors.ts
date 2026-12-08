export class DomainError extends Error {
  status: number;
  code?: string;
  canDeactivate?: boolean;

  constructor(
    message: string,
    status = 400,
    code?: string,
    canDeactivate = false
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.canDeactivate = canDeactivate;
  }
}
