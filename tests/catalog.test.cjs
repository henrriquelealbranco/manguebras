require('./register-typescript.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { queryProducts, parseCatalogParams, listMontadoras, catalogSearchUrl, productMontadoras } = require('../src/lib/catalog.ts');
const { PRODUCTS } = require('../src/data/products.ts');
const query = (params) => queryProducts({ ordenar: 'relevancia', ...params });

test('SKU exato ignora filtros anteriores sem trazer peças por referência parcial', () => {
  for (const [q, code] of [['001548','1548'],['1548','1548'],['2362','2362'],['002362','2362']]) {
    assert.deepEqual(query({q, montadora:'mercedes-benz', categoria:'miudezas-diesel'}).map(p=>p.code), [code]);
  }
});
test('consulta interpretada não exibe chips incompatíveis com SKU exato', () => {
  const parsed = parseCatalogParams({q:'2362',montadora:'mercedes-benz',categoria:'miudezas-diesel',linha:'pesada'});
  assert.equal(parsed.montadora,undefined);
  assert.equal(parsed.categoria,undefined);
  assert.equal(parsed.linha,undefined);
});
test('formulário remove filtros apenas quando encontra o código exato', () => {
  assert.equal(catalogSearchUrl('?montadora=mercedes-benz&categoria=miudezas-diesel','002362'),'/produtos?q=002362');
  const url = new URL(catalogSearchUrl('?montadora=mercedes-benz','radiador'),'https://example.test');
  assert.equal(url.searchParams.get('montadora'),'mercedes-benz');
});
test('montadoras vêm da ficha técnica incluindo modelos e aplicações múltiplas', () => {
  assert.ok(query({montadora:'scania'}).some(p=>p.code==='2362'));
  assert.ok(!query({montadora:'mercedes-benz'}).some(p=>p.code==='2362'));
  const expected=PRODUCTS.filter(p=>p.ficha.montadora==='Mercedes-Benz');
  const found=new Set(query({montadora:'mercedes-benz'}).map(p=>p.code));
  assert.ok(expected.length>500);
  for(const p of expected) assert.ok(found.has(p.code),`Mercedes ausente: ${p.code}`);
  assert.deepEqual(productMontadoras({montadora:'Mangueiras',ficha:{montadora:'Volkswagen Ford'}}),['ford','volkswagen']);
  assert.deepEqual(productMontadoras({montadora:'Mangueiras',ficha:{montadora:'Mercedez-Benz Sprinter'}}),['mercedes-benz']);
  assert.deepEqual(productMontadoras({montadora:'Mangueiras',ficha:{montadora:'VW/Ford Cargo'}}),['ford','volkswagen']);
  assert.deepEqual(productMontadoras({montadora:'Mangueiras',ficha:{montadora:'Mangueiras'}}),[]);
  assert.deepEqual(productMontadoras({montadora:'Abraçadeiras',ficha:{montadora:'Meredes-Benz',grupo:'MERCEDES-BENZ – Abraçadeiras Especiais'}}),['mercedes-benz']);
  assert.deepEqual(productMontadoras({montadora:'Mangueiras',ficha:{montadora:'Sprinter CDI',grupo:'MERCEDES-BENZ SPRINTER – Mangueiras'}}),['mercedes-benz']);
});
test('contagens de todas as montadoras correspondem aos produtos filtrados', () => {
  for(const m of listMontadoras()) assert.equal(m.count,query({montadora:m.slug}).length,m.name);
});
test('busca textual continua respeitando filtros e número original continua pesquisável', () => {
  const filtered=query({q:'radiador',montadora:'mercedes-benz'});
  assert.ok(filtered.length>0);
  assert.ok(filtered.every(p=>query({montadora:'mercedes-benz'}).some(x=>x.code===p.code)));
  assert.ok(query({q:'1358202'}).some(p=>p.code==='2362'));
  assert.equal(query({q:'zzzz-sem-peca-999999'}).length,0);
});
