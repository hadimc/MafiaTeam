export function shouldRenewOnLaunch(isNative: boolean): boolean {
  return isNative;
}

export function shouldRenewOnState(isNative: boolean, isActive: boolean): boolean {
  return isNative && isActive;
}
