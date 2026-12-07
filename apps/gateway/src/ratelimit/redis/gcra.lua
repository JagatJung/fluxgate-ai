-- Atomic Dual-Dimension GCRA (RPS + TPM) using Redis server clock.
-- KEYS[1]: rps_tat_key
-- KEYS[2]: tpm_tat_key
-- ARGV[1]: rps_limit (requests per second)
-- ARGV[2]: rps_burst (max burst requests)
-- ARGV[3]: tpm_limit (tokens per minute)
-- ARGV[4]: tpm_burst (max burst tokens)
-- ARGV[5]: estimated_tokens (integer >= 1)

local time_parts = redis.call('TIME')
local now_us = tonumber(time_parts[1]) * 1000000 + tonumber(time_parts[2])

local rps_limit = tonumber(ARGV[1])
local rps_burst = tonumber(ARGV[2])
local tpm_limit = tonumber(ARGV[3])
local tpm_burst = tonumber(ARGV[4])
local est_tokens = tonumber(ARGV[5])

local rps_emission_us = 1000000 / rps_limit
local rps_burst_offset_us = rps_burst * rps_emission_us

local tpm_emission_us = 60000000 / tpm_limit
local tpm_burst_offset_us = tpm_burst * tpm_emission_us

local raw_rps = redis.call('GET', KEYS[1])
local rps_tat = raw_rps and tonumber(raw_rps) or now_us
if rps_tat < now_us then
  rps_tat = now_us
end

local raw_tpm = redis.call('GET', KEYS[2])
local tpm_tat = raw_tpm and tonumber(raw_tpm) or now_us
if tpm_tat < now_us then
  tpm_tat = now_us
end

local rps_new_tat = rps_tat + rps_emission_us
local rps_allow_at = rps_new_tat - rps_burst_offset_us
local rps_allowed = now_us >= rps_allow_at

local tpm_new_tat = tpm_tat + (est_tokens * tpm_emission_us)
local tpm_allow_at = tpm_new_tat - tpm_burst_offset_us
local tpm_allowed = now_us >= tpm_allow_at

if rps_allowed and tpm_allowed then
  -- Convert microsecond delta (tat - now) to seconds for Redis EX TTL: ceil((tat - now)/1e6) + 60
  local rps_ttl = math.max(1, math.ceil((rps_new_tat - now_us) / 1000000) + 60)
  local tpm_ttl = math.max(1, math.ceil((tpm_new_tat - now_us) / 1000000) + 60)
  redis.call('SET', KEYS[1], string.format('%.0f', rps_new_tat), 'EX', rps_ttl)
  redis.call('SET', KEYS[2], string.format('%.0f', tpm_new_tat), 'EX', tpm_ttl)

  local rem_rps = math.max(0, math.floor((now_us + rps_burst_offset_us - rps_new_tat) / rps_emission_us))
  local rem_tpm = math.max(0, math.floor((now_us + tpm_burst_offset_us - tpm_new_tat) / tpm_emission_us))
  local reset_rps = math.max(0, math.ceil((rps_new_tat - now_us) / 1000000))
  local reset_tpm = math.max(0, math.ceil((tpm_new_tat - now_us) / 1000000))

  return { 1, rem_rps, reset_rps, rem_tpm, reset_tpm, 0, 0 }
end

local rps_wait_us = rps_allowed and 0 or (rps_allow_at - now_us)
local tpm_wait_us = tpm_allowed and 0 or (tpm_allow_at - now_us)
local max_wait_us = math.max(rps_wait_us, tpm_wait_us)
local retry_after = math.max(1, math.ceil(max_wait_us / 1000000))

local rem_rps = math.max(0, math.floor((now_us + rps_burst_offset_us - rps_tat) / rps_emission_us))
local rem_tpm = math.max(0, math.floor((now_us + tpm_burst_offset_us - tpm_tat) / tpm_emission_us))
local reset_rps = math.max(0, math.ceil((rps_tat - now_us) / 1000000))
local reset_tpm = math.max(0, math.ceil((tpm_tat - now_us) / 1000000))

-- violated_code: 1 = rps, 2 = tpm
local violated = 1
if rps_allowed and not tpm_allowed then
  violated = 2
elseif not rps_allowed and not tpm_allowed and tpm_wait_us > rps_wait_us then
  violated = 2
end

return { 0, rem_rps, reset_rps, rem_tpm, reset_tpm, retry_after, violated }
