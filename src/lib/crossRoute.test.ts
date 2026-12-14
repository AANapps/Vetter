import { describe, expect, it } from 'vitest';
import { crossRoute, routeFor } from './crossRoute';

const tab = (text: string, here: 'hire' | 'work') => crossRoute(text, here, { admin: true })?.tab ?? null;

describe('crossRoute', () => {
  it('sends Work asks from Hire to Work', () => {
    expect(tab('I want to create an agent', 'hire')).toBe('business-agents');
    expect(tab('build an AI agent that answers support emails', 'hire')).toBe('business-agents');
    expect(tab('set up an automation for new invoices', 'hire')).toBe('business-map');
    expect(tab('open my CRM', 'hire')).toBe('business-projects');
    expect(tab('I want to test my AI agent built on Claude', 'hire')).toBe('business-agent-tests');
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

const to = (text: string, here: 'hire' | 'work') => routeFor(text, here, { admin: false })?.tab ?? null;

describe('routeFor', () => {
  it('shows the way to settings from any chat', () => {
    expect(to('how do I edit my profile?', 'hire')).toBe('action:profile');
    expect(to('change my photo', 'work')).toBe('action:profile');
    expect(to('update our company logo', 'hire')).toBe('action:company');
    expect(to('I want to upgrade', 'hire')).toBe('action:plans');
    expect(to('where are my invoices', 'work')).toBe('action:plans');
    expect(to('invite a colleague', 'hire')).toBe('action:profile');
    expect(to('delete my account', 'hire')).toBe('action:delete');
    expect(to('where are the guides', 'hire')).toBe('guides');
  });
  it('opens pages by name', () => {
    expect(to('open my jobs', 'hire')).toBe('business-jobs');
    expect(to('take me to the candidates page', 'hire')).toBe('business-candidates');
    expect(to('open the CRM', 'hire')).toBe('business-projects');
    expect(to('go to candidates', 'work')).toBe('business-home');
  });
  it('leaves the chat its own work', () => {
    expect(to('create a job for a data analyst', 'hire')).toBeNull();
    expect(to('find candidates whose profile mentions SQL', 'hire')).toBeNull();
    expect(to('make a test plan for a support role', 'hire')).toBeNull();
    expect(to('show me Sam\'s profile', 'hire')).toBeNull();
  });
});

describe('account settings', () => {
  it('opens settings for password and email', () => {
    expect(routeFor('how do I change my password', 'hire', { admin: false })?.tab).toBe('action:settings');
    expect(routeFor('update my email', 'work', { admin: false })?.tab).toBe('action:settings');
  });
});
