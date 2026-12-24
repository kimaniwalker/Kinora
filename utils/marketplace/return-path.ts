export function bookingReturnPath(value: string | string[] | undefined) {
  if (typeof value !== "string" || value.length > 136 || !/^\/businesses\/[a-z0-9]+(?:-[a-z0-9]+)*#booking-request-heading$/.test(value)) return "/";
  return value;
}