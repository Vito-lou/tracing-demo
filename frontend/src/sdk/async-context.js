// src/sdk/async-context.js
import 'zone.js';

export class AsyncLocalStorage {
    constructor() {
        this.zone = Zone.current;
    }

    run(store, callback) {
        const newZone = this.zone.fork({
            name: 'TracingZone',
            properties: { store }
        });
        return newZone.run(callback);
    }

    getStore() {
        return Zone.current.get('store');
    }
}