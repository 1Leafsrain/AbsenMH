// Load NestJS ESM packages before CommonJS dependants (@nestjs/throttler) require() them.
import '@nestjs/common';
import '@nestjs/core';
