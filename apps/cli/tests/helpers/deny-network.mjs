import dgram from 'node:dgram';
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';

function denied(operation) {
  return function denyNetworkOperation() {
    throw new Error('NEXUS_LENS_NETWORK_BLOCKED:' + operation);
  };
}

globalThis.fetch = denied('fetch');
net.connect = denied('net.connect');
net.createConnection = denied('net.createConnection');
tls.connect = denied('tls.connect');
http.request = denied('http.request');
http.get = denied('http.get');
https.request = denied('https.request');
https.get = denied('https.get');
dgram.createSocket = denied('dgram.createSocket');
dns.lookup = denied('dns.lookup');
dns.resolve = denied('dns.resolve');
