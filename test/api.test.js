const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');

const SOL = 'So11111111111111111111111111111111111111112';
const FIRST = '2026-01-01T00:00:00Z';
const SECOND = '2026-01-01T01:00:00Z';
const queries = [];
let influx;
let server;
let base;

// The routes are served over real HTTP, on an in-memory token list and a fake InfluxDB that records the queries it gets.
before(async () => {
    influx = http.createServer((req, res) => {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
            queries.push(JSON.parse(body).query);
            const rows = queries.at(-1).includes('"raw_prices"')
                ? [[FIRST, 15, 'price']]
                : [
                    [FIRST, 10, 'open'], [FIRST, 12, 'close'], [FIRST, 32, 'rsi'],
                    [SECOND, 12, 'open'], [SECOND, 20, 'close'], [SECOND, 90, 'rsi']
                ];
            res.setHeader('Content-Type', 'text/csv');
            res.end([
                '#datatype,string,long,dateTime:RFC3339,double,string',
                '#group,false,false,false,false,true',
                '#default,_result,,,,',
                ',result,table,_time,_value,_field',
                ...rows.map(([time, value, field], table) => `,,${table},${time},${value},${field}`),
                '',
                ''
            ].join('\r\n'));
        });
    });
    await new Promise(resolve => influx.listen(0, '127.0.0.1', resolve));

    process.env.INFLUXDB_URL = `http://127.0.0.1:${influx.address().port}`;
    process.env.INFLUXDB_TOKEN = 'test';
    process.env.INFLUXDB_ORG = 'test';
    process.env.INFLUXDB_BUCKET = 'test';

    const Token = require('../src/models/Token');
    Token.findByAddress = async address => (address === SOL ? { symbol: 'SOL', is_active: true } : null);

    const app = express();
    app.use(express.json());
    app.use('/api/ohlcv', require('../src/routes/ohlcv'));
    app.use('/api/tokens', require('../src/routes/tokens'));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => {
    server.close();
    server.closeAllConnections();
    influx.close();
    influx.closeAllConnections();
});

test('candles are grouped by date and the limit of the caller is applied', async () => {
    const response = await fetch(`${base}/ohlcv/${SOL}/1h?limit=5`);
    const { data } = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.token, 'SOL');
    assert.equal(data.ohlcv.length, 2);
    const first = data.ohlcv.find(candle => candle.open === 10);
    assert.equal(first.close, 12);
    assert.match(queries.at(-1), /limit\(n: 5\)/);
});

test('without a limit, 200 candles are asked for', async () => {
    await fetch(`${base}/ohlcv/${SOL}/1h`);

    assert.match(queries.at(-1), /limit\(n: 200\)/);
});

test('the numbers of the query string are numbers for the RSI statistics', async () => {
    const response = await fetch(`${base}/ohlcv/rsi-performance/${SOL}/1h?rsi_target=30&operation=achat`);
    const { data } = await response.json();

    assert.equal(response.status, 200);
    assert.strictEqual(data.rsi_target, 30);
    // As text, "30" + 5 would be 305 and the second candle (RSI 90) would be counted too.
    assert.equal(data.total_bougies_trouvees, 1);
    assert.deepEqual(data.variations.map(({ rsi, variation }) => ({ rsi, variation })), [{ rsi: 32, variation: 0.25 }]);
});

test('an unknown token is a 404 and does not reach the database', async () => {
    const asked = queries.length;
    const response = await fetch(`${base}/ohlcv/EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/1h`);

    assert.equal(response.status, 404);
    assert.equal(queries.length, asked);
});

test('a token with an invalid address is refused', async () => {
    const response = await fetch(`${base}/tokens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contract_address: 'not-an-address', symbol: 'BAD' })
    });

    assert.equal(response.status, 400);
});
