// Test script to verify CrewAI setup with API key
require('dotenv').config();

console.log('Testing CrewAI Configuration...\n');

// Read configuration from environment
const crewaiApiKey = process.env.CREWAI_API_KEY;
const crewaiModel = process.env.CREWAI_MODEL || 'gpt-4o-mini';
const adminAgentEnabled = process.env.CREWAI_ADMIN_AGENT_ENABLED === 'true';
const workerCount = parseInt(process.env.CREWAI_WORKER_COUNT || '3');
const workerRoles = (process.env.CREWAI_WORKER_ROLES || 'planner,code-reviewer,content-writer').split(',');
const taskDistribution = process.env.CREWAI_TASK_DISTRIBUTION || 'strategy-round-robin';
const generateReports = process.env.CREWAI_GENERATE_REPORTS === 'true';
const reportFormat = process.env.CREWAI_REPORT_FORMAT || 'markdown';

console.log('🔑 API Key configured:', crewaiApiKey ? 'YES (starts with ' + crewaiApiKey.substring(0, 10) + '...)' : 'NO');
console.log('🤖 Model:', crewaiModel);
console.log('👑 Admin Agent enabled:', adminAgentEnabled ? 'YES' : 'NO');
console.log('👥 Worker count:', workerCount);
console.log('📋 Worker roles:', workerRoles.join(', '));
console.log('🔄 Task distribution:', taskDistribution);
console.log('📊 Reports enabled:', generateReports ? 'YES' : 'NO');
console.log('📄 Report format:', reportFormat);

console.log('\n--- Configuration Summary ---');

// Validate configuration
let valid = true;

if (!crewaiApiKey || crewaiApiKey === 'sk-your-openai-api-key-here') {
  console.log('❌ ERROR: Please replace the placeholder API key with your actual OpenAI key');
  console.log('   Get your key from: https://platform.openai.com/account/api-keys');
  valid = false;
}

if (valid) {
  console.log('✅ All configuration looks good!');
  console.log('\nTo test actual CrewAI functionality:');
  console.log('1. Ensure you have a valid OpenAI API key with sufficient credits');
  console.log('2. Run: node --import dotenv/config node_modules/crewai/index.js or similar');
  console.log('3. The admin agent will distribute tasks to worker agents');
  console.log('4. Workers will complete tasks and generate reports');
}