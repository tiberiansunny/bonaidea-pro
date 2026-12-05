export function track(env: unknown, app: string, event: string, o?: Record<string, unknown>): Promise<void>;
export function initUser(initData: string): { id: number | null; sp: string };
export function withTracking<H>(app: string, handler: H, map: (path: string, body: any, req: Request) => [string, Record<string, unknown>][]): H;
export function botEvents(body: any): [string, Record<string, unknown>][];
