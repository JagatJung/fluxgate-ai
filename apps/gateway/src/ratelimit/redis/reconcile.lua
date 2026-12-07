-- Post-stream TPM reconciliation using Redis server clock.
-- KEYS[1]: tpm_tat_key
-- ARGV[1]: tpm_limit (tokens per minute)
-- ARGV[2]: estimated_tokens
-- ARGV[3]: actual_tokens

local time_parts = redis.call('TIME')
local now_us = tonumber(time_parts[1]) * 1000000 + tonumber(time_parts[2])

local tpm_limit = tonumber(ARGV[1])
local est_tokens = tonumber(ARGV[2])
local actual_tokens = tonumber(ARGV[3])
local delta_tokens = actual_tokens - est_tokens

if delta_tokens == 0 then
  return { 0, 0 }
end

local tpm_emission_us = 60000000 / tpm_limit
local raw_tpm = redis.call('GET', KEYS[1])
local tpm_tat = raw_tpm and tonumber(raw_tpm) or now_us

local adjusted_tat = tpm_tat
if delta_tokens < 0 then
  adjusted_tat = math.max(now_us, tpm_tat + (delta_tokens * tpm_emission_us))
else
  adjusted_tat = math.max(now_us, tpm_tat) + (delta_tokens * tpm_emission_us)
end

-- Convert microsecond delta (tat - now) to seconds for Redis EX TTL
local ttl_sec = math.max(60, math.ceil(math.max(0, adjusted_tat - now_us) / 1000000) + 60)
redis.call('SET', KEYS[1], string.format('%.0f', adjusted_tat), 'EX', ttl_sec)

local reset_sec = math.max(0, math.ceil((adjusted_tat - now_us) / 1000000))
return { delta_tokens, reset_sec }
