import { describe, expect, it } from 'vitest';
import { loadServerConfig } from '../../server/config';
import {
  handleCalculateDistance,
  handleHealth,
  handleOrderQuote,
} from '../../server/handlers';

describe('API handler unit tests', () => {
  it('returns health payload reflecting configuration', () => {
    const config = loadServerConfig({
      nodeEnv: 'test',
      appVersion: '2.1.0',
      supabaseConfigured: true,
    });
    const res = handleHealth(config);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('hungrab-api');
    expect(res.body.version).toBe('2.1.0');
    expect(res.body.environment).toBe('test');
    expect(res.body.supabaseConfigured).toBe(true);
  });

  it('validates coordinate ranges in distance handler', () => {
    const badLat = handleCalculateDistance({
      origin: { lat: 120, lng: 126.2 },
      destination: { lat: 6.9, lng: 126.2 },
    });
    expect(badLat.status).toBe(400);

    const valid = handleCalculateDistance({
      origin: { lat: 6.9551, lng: 126.2166 },
      destination: { lat: 6.958, lng: 126.219 },
      maxRadiusKm: 5,
    });
    expect(valid.status).toBe(200);
    expect(valid.body.withinRadius).toBe(true);
  });

  it('calculates order quotes and caps discounts at subtotal', () => {
    const quote = handleOrderQuote({
      orderType: 'delivery',
      items: [
        { name: 'Chicken Inasal', unitPrice: 150, quantity: 2, optionsDelta: 20 },
      ],
      deliveryFee: 45,
      promoDiscount: 500,
    });

    expect(quote.status).toBe(200);
    expect(quote.body.subtotal).toBe(340);
    expect(quote.body.discount).toBe(340);
    expect(quote.body.deliveryFee).toBe(45);
    expect(quote.body.total).toBe(45);
  });

  it('waives delivery fee for pickup and reservation orders', () => {
    const pickupQuote = handleOrderQuote({
      orderType: 'pickup',
      items: [{ name: 'Halo-Halo', unitPrice: 95, quantity: 1 }],
      deliveryFee: 40,
    });

    expect(pickupQuote.status).toBe(200);
    expect(pickupQuote.body.deliveryFee).toBe(0);
    expect(pickupQuote.body.total).toBe(95);
  });
});
