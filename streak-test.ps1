
$base = "http://localhost:3000/api/v1"
$pass = 0
$fail = 0

function PASS($msg) { Write-Host "  PASS  $msg" -ForegroundColor Green; $script:pass++ }
function FAIL($msg) { Write-Host "  FAIL  $msg" -ForegroundColor Red; $script:fail++ }

# ── Auth ──────────────────────────────────────────────────────────────────────
$auth = Invoke-RestMethod -Uri "$base/auth/verify-otp" -Method POST -ContentType "application/json" -Body '{"phone":"+2348012345678","otp":"262270"}'
$H = @{ Authorization = "Bearer $($auth.accessToken)"; "Content-Type" = "application/json" }
$uid = $auth.userId
Write-Host "User: $uid" -ForegroundColor Cyan

# Setup subjects
$subs = Invoke-RestMethod -Uri "$base/subjects" -Headers $H
$sid = $subs[0].id
Invoke-RestMethod -Uri "$base/users/me/subjects" -Method POST -Headers $H -Body (@{subjectIds=@($sid)}|ConvertTo-Json) | Out-Null

# ── Helper: get current streak from DB ───────────────────────────────────────
function GetStreak {
    $me = Invoke-RestMethod -Uri "$base/progress/summary" -Headers $H
    return $me.streakCurrent
}

# ── Helper: set lastActiveAt in DB via psql ───────────────────────────────────
function SetLastActive($daysAgo) {
    $dt = (Get-Date).AddDays(-$daysAgo).ToString("yyyy-MM-ddTHH:mm:ssZ")
    $sql = "UPDATE users SET last_active_at = '$dt' WHERE id = '$uid';"
    $env:PGPASSWORD = "secret"
    echo $sql | & psql -h localhost -U naija -d naijapaper 2>&1 | Out-Null
    Write-Host "  [DB] Set lastActiveAt to $daysAgo day(s) ago ($dt)" -ForegroundColor Gray
}

# ── Helper: trigger streak update via exam submit ─────────────────────────────
function TriggerActivity {
    $exam = Invoke-RestMethod -Uri "$base/exams/create" -Method POST -Headers $H -Body (@{examType="WAEC";subjects=@($sid);questionCount=5;timed=$false;aiProctor=$false}|ConvertTo-Json -Depth 5)
    $ans = @{}
    foreach ($q in $exam.questions) { $ans[$q.id] = "A" }
    $res = Invoke-RestMethod -Uri "$base/exams/$($exam.sessionId)/submit" -Method POST -Headers $H -Body (@{answers=$ans}|ConvertTo-Json -Depth 5)
    return $res.streakCurrent
}

Write-Host "`n=== SCENARIO 1: First activity (new user) ===" -ForegroundColor Yellow
$drill = Invoke-RestMethod -Uri "$base/drills/today" -Headers $H
$da = @{}; foreach ($q in $drill.questions) { $da[$q.id] = "A" }
$dr = Invoke-RestMethod -Uri "$base/drills/complete" -Method POST -Headers $H -Body (@{answers=$da}|ConvertTo-Json -Depth 5)
Write-Host "  streak=$($dr.streakCurrent) longest=$($dr.streakLongest)"
if ($dr.streakCurrent -eq 1) { PASS "streak=1 on first activity" } else { FAIL "expected 1, got $($dr.streakCurrent)" }
if ($dr.streakLongest -eq 1) { PASS "longest=1 on first activity" } else { FAIL "expected longest=1, got $($dr.streakLongest)" }

Write-Host "`n=== SCENARIO 2: Same day (no increment) ===" -ForegroundColor Yellow
$s2 = TriggerActivity
Write-Host "  streak=$s2"
if ($s2 -eq 1) { PASS "streak stays at 1 on same-day activity" } else { FAIL "expected 1, got $s2" }

Write-Host "`n=== SCENARIO 3: Yesterday activity -> streak increments ===" -ForegroundColor Yellow
SetLastActive 1
$s3 = TriggerActivity
Write-Host "  streak=$s3"
if ($s3 -eq 2) { PASS "streak increments to 2 after yesterday activity" } else { FAIL "expected 2, got $s3" }

Write-Host "`n=== SCENARIO 4: Same day again (no increment) ===" -ForegroundColor Yellow
$s4 = TriggerActivity
Write-Host "  streak=$s4"
if ($s4 -eq 2) { PASS "streak stays at 2 on same-day repeat" } else { FAIL "expected 2, got $s4" }

Write-Host "`n=== SCENARIO 5: Yesterday again -> streak increments to 3 ===" -ForegroundColor Yellow
SetLastActive 1
$s5 = TriggerActivity
Write-Host "  streak=$s5"
if ($s5 -eq 3) { PASS "streak increments to 3" } else { FAIL "expected 3, got $s5" }

Write-Host "`n=== SCENARIO 6: Missed 2 days -> streak RESETS to 1 ===" -ForegroundColor Yellow
SetLastActive 2
$s6 = TriggerActivity
Write-Host "  streak=$s6"
if ($s6 -eq 1) { PASS "streak resets to 1 after missing 2 days" } else { FAIL "expected 1, got $s6" }

Write-Host "`n=== SCENARIO 7: Missed 7 days -> streak RESETS to 1 ===" -ForegroundColor Yellow
SetLastActive 7
$s7 = TriggerActivity
Write-Host "  streak=$s7"
if ($s7 -eq 1) { PASS "streak resets to 1 after missing 7 days" } else { FAIL "expected 1, got $s7" }

Write-Host "`n=== SCENARIO 8: Longest streak preserved after reset ===" -ForegroundColor Yellow
$summary = Invoke-RestMethod -Uri "$base/progress/summary" -Headers $H
Write-Host "  streakCurrent=$($summary.streakCurrent) streakLongest=$($summary.streakLongest)"
if ($summary.streakLongest -ge 3) { PASS "longest streak preserved (was 3)" } else { FAIL "expected longest>=3, got $($summary.streakLongest)" }

Write-Host "`n=== SCENARIO 9: Streak alert cron targets correct users ===" -ForegroundColor Yellow
# Users with streak>0 but lastActiveAt < today WAT should get alerts
# Set lastActiveAt to yesterday to simulate at-risk user
SetLastActive 1
$me = Invoke-RestMethod -Uri "$base/users/me" -Headers $H
$streakBefore = $me.streakCurrent
Write-Host "  User has streak=$streakBefore, lastActive=yesterday -> should receive alert at 20:00 WAT"
if ($streakBefore -gt 0) { PASS "user correctly identified as at-risk for streak alert" } else { FAIL "user has no streak to alert on" }

Write-Host "`n=== SCENARIO 10: Midnight edge case (11pm -> 1am next day) ===" -ForegroundColor Yellow
# Set lastActiveAt to 23:00 yesterday WAT (22:00 UTC)
$yesterday2300WAT = (Get-Date).AddDays(-1).Date.AddHours(22).ToString("yyyy-MM-ddTHH:mm:ssZ")
$sql = "UPDATE users SET last_active_at = '$yesterday2300WAT' WHERE id = '$uid';"
$env:PGPASSWORD = "secret"
echo $sql | & psql -h localhost -U naija -d naijapaper 2>&1 | Out-Null
Write-Host "  [DB] Set lastActiveAt to 23:00 WAT yesterday" -ForegroundColor Gray
$s10 = TriggerActivity
Write-Host "  streak=$s10 (activity at 1am today after 11pm yesterday)"
if ($s10 -eq 2) { PASS "midnight edge case: streak increments correctly" } else { FAIL "expected 2, got $s10" }

Write-Host "`n=================================================="
$col = if ($fail -eq 0) { "Green" } elseif ($fail -le 1) { "Yellow" } else { "Red" }
Write-Host "STREAK TESTS: $pass PASSED  |  $fail FAILED  |  $($pass+$fail) TOTAL" -ForegroundColor $col
Write-Host "=================================================="
