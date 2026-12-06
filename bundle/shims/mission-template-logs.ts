/* eslint-disable @typescript-eslint/no-explicit-any -- imitates private CloudTAK objects the plugin has no types for */
/** Stand-in for CloudTAK base/mission-template-logs.ts over REST (no cache). */
import { server } from './std.ts';

export default class MissionTemplateLogs {
    constructor(private template: string) {}

    async list(): Promise<any[]> {
        const res = await server.GET('/api/template/mission/{:mission}/log', {
            params: { path: { ':mission': this.template }, query: { limit: 100, page: 0, order: 'asc', sort: 'name', filter: '' } },
        });
        if (res.error) throw new Error(res.error.message);
        return res.data.items;
    }
}
