import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiHandler } from '../../server/app';

describe('HunGrab HTTP API integration tests', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer(
      createApiHandler({
        nodeEnv: 'test',
        appVersion: '1.0.0-test',
        serveStatic: false,
      })
    );

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const address = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('GET /api/health returns 200 OK with service status', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.status).toBe('ok');
    expect(json.service).toBe('hungrab-api');
    expect(json.version).toBe('1.0.0-test');
    expect(typeof json.timestamp).toBe('string');
  });

  it('POST /api/distance computes distance and radius eligibility', async () => {
    const res = await fetch(`${baseUrl}/api/distance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: { lat: 6.9551, lng: 126.2166 },
        destination: { lat: 6.965, lng: 126.225 },
        maxRadiusKm: 5,
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      distanceKm: number;
      label: string;
      withinRadius: boolean;
    };
    expect(json.distanceKm).toBeGreaterThan(0);
    expect(json.withinRadius).toBe(true);
    expect(json.label).toContain('km away');
  });

  it('POST /api/stores/status evaluates store open/closed state', async () => {
    const res = await fetch(`${baseUrl}/api/stores/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approval_status: 'approved',
        store_status: 'open',
        manual_override_closed: true,
      }),
    });

    expect(res.status).toBe(200);
    const json = (await res.json()) as { isOpen: boolean; reason: string };
    expect(json).toEqual({
      isOpen: false,
      reason: 'Closed manually by seller',
    });
  });

  it('POST /api/orders/quote calculates totals and enforces delivery radius', async () => {
    const validRes = await fetch(`${baseUrl}/api/orders/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderType: 'delivery',
        items: [{ name: 'Burger', unitPrice: 120, quantity: 2 }],
        deliveryFee: 30,
        promoDiscount: 20,
        storeCoords: { lat: 6.9551, lng: 126.2166 },
        customerCoords: { lat: 6.96, lng: 126.22 },
        deliveryRadiusKm: 5,
      }),
    });

    expect(validRes.status).toBe(200);
    const validJson = (await validRes.json()) as {
      subtotal: number;
      deliveryFee: number;
      discount: number;
      total: number;
    };
    expect(validJson.subtotal).toBe(240);
    expect(validJson.deliveryFee).toBe(30);
    expect(validJson.discount).toBe(20);
    expect(validJson.total).toBe(250);

    const outOfRangeRes = await fetch(`${baseUrl}/api/orders/quote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderType: 'delivery',
        items: [{ name: 'Burger', unitPrice: 120, quantity: 1 }],
        deliveryFee: 30,
        storeCoords: { lat: 6.9551, lng: 126.2166 },
        customerCoords: { lat: 7.0731, lng: 125.6128 },
        deliveryRadiusKm: 10,
      }),
    });

    expect(outOfRangeRes.status).toBe(422);
  });

  it('returns 400 for malformed JSON and 404 for unknown API routes', async () => {
    const badJson = await fetch(`${baseUrl}/api/distance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-valid-json',
    });
    expect(badJson.status).toBe(400);

    const notFound = await fetch(`${baseUrl}/api/does-not-exist`);
    expect(notFound.status).toBe(404);
  });
});
