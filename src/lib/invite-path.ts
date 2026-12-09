export function invitePath(inviteCode: string) {
  return `/invite/${encodeURIComponent(inviteCode)}`
}

export function inviteAuthPath(page: "sign-in" | "sign-up", inviteCode?: string) {
  return inviteCode ? `/${page}?invite=${encodeURIComponent(inviteCode)}` : `/${page}`
}

export function authDestination(invite: string | string[] | undefined) {
  return typeof invite === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(invite)
    ? invite : undefined
}
