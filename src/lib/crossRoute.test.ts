import { describe, expect, it } from 'vitest';
import { crossRoute } from './crossRoute';

const tab = (text: string, here: 'hire' | 'work') => crossRoute(text, here, { admin: true })?.tab ?? null;

describe('crossRoute', () => {
  it('sends Work asks from Hire to Work', () => {
    expect(tab('I want to create an agent', 'hire')).toBe('business-agents');
    expect(tab('build an AI agent that answers support emails', 'hire')).toBe('business-agents');
    expect(tab('set up an automation for new invoices', 'hire')).toBe('business-map');
    expect(tab('open my CRM', 'hire')).toBe('business-projects');
    expect(tab('add a deal for Acme', 'hire')).toBe('business-projects');
  });
  it('keeps hiring asks in Hire', () => {
    expect(tab('create a test for a CRM admin', 'hire')).toBeNull();
    expect(tab('we need an automation engineer', 'hire')).toBeNull();
    expect(tab('create a job simulation for a data analyst', 'hire')).toBeNull();
    expect(tab('find candidates who know Salesforce', 'hire')).toBeNull();
  });
  it('leaves questions to the chat', () => {
    expect(tab('how many agents do we have?', 'hire')).toBeNull();
  });
  it('sends hiring asks from Work to Hire', () => {
    expect(tab('I want to create a job simulation', 'work')).toBe('business-home');
    expect(tab('help me find candidates for my analyst job', 'work')).toBe('business-home');
    expect(tab('train my team on Excel', 'work')).toBe('business-training');
    expect(tab('add a deal for Acme', 'work')).toBeNull();
    expect(tab('build an agent to screen candidates', 'work')).toBeNull();
  });
  it('tells people when Work is coming soon', () => {
    expect(crossRoute('create an agent', 'hire', { admin: false })?.text).toMatch(/coming soon/);
  });
});
