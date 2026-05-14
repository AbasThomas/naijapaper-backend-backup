$base = "http://localhost:3000/api/v1"
$script:pass = 0
$script:fail = 0

$auth = Invoke-RestMethod -Uri "$base/auth/verify-otp" -Method POST -ContentType "application/json" -Body '{"phone":"+2348099999999","otp":"835201"}'
$script:H = @{ Authorization = "Bearer $($auth.accessToken)"; "Content-Type" = "application/json" }
Write-Host "Token OK - userId: $($auth.userId)"

function T($label,$method,$path,$body=$null) {
    try {
        $p = @{ Uri="$base$path"; Method=$method; Headers=$script:H }
        if ($body) { $p.Body = ($body | ConvertTo-Json -Depth 5) }
        $r = Invoke-RestMethod @p
        Write-Host "PASS  $label" -ForegroundColor Green
        $script:pass++
        return $r
    } catch {
        $c = $_.Exception.Response.StatusCode.value__
        $m = ($_.ErrorDetails.Message | ConvertFrom-Json -EA 0).message
        Write-Host "FAIL  $label  [HTTP $c] $m" -ForegroundColor Red
        $script:fail++
        return $null
    }
}

T "PATCH /users/me" PATCH "/users/me" @{ name="Naija Student"; state="Lagos"; examTarget="WAEC"; examDate="2026-05-15T00:00:00Z" } | Out-Null
$subs = Invoke-RestMethod -Uri "$base/subjects" -Headers $script:H
$subId = $subs[0].id
Invoke-RestMethod -Uri "$base/users/me/subjects" -Method POST -Headers $script:H -Body (@{subjectIds=@($subId)}|ConvertTo-Json) | Out-Null

Write-Host "--- EXAMS ---"
$exam = T "POST /exams/create" POST "/exams/create" @{ examType="WAEC"; subjects=@($subId); questionCount=5; timed=$false; aiProctor=$false }
$sid = $exam.sessionId
T "GET /exams/recent" GET "/exams/recent" | Out-Null
T "GET /exams/:id" GET "/exams/$sid" | Out-Null
$answers = @{}
foreach ($q in $exam.questions) { $answers[$q.id] = "A" }
$res = T "POST /exams/:id/submit" POST "/exams/$sid/submit" @{ answers=$answers }
if ($res) { Write-Host "      score=$($res.score)%  xp=$($res.xpEarned)  streak=$($res.streakCurrent)" -ForegroundColor Gray }
T "GET /exams/:id/results" GET "/exams/$sid/results" | Out-Null
T "GET /exams/:id/review" GET "/exams/$sid/review" | Out-Null

Write-Host "--- DRILLS ---"
$drill = T "GET /drills/today" GET "/drills/today"
$da = @{}
foreach ($q in $drill.questions) { $da[$q.id] = "B" }
$dr = T "POST /drills/complete" POST "/drills/complete" @{ answers=$da }
if ($dr) { Write-Host "      correct=$($dr.correct)/$($dr.total)  xp=$($dr.xpEarned)  streak=$($dr.streakCurrent)" -ForegroundColor Gray }

Write-Host "--- PROGRESS & GAMIFICATION ---"
T "GET /progress/heatmap" GET "/progress/heatmap" | Out-Null
T "GET /progress/summary" GET "/progress/summary" | Out-Null
T "GET /leaderboard national" GET "/leaderboard?scope=national" | Out-Null
T "GET /leaderboard state" GET "/leaderboard?scope=state&state=Lagos" | Out-Null
T "GET /leaderboard/me" GET "/leaderboard/me" | Out-Null
T "GET /achievements" GET "/achievements" | Out-Null
T "GET /achievements/progress" GET "/achievements/progress" | Out-Null
T "GET /challenges/active" GET "/challenges/active" | Out-Null

Write-Host "--- FLASHCARDS & STUDY PLAN ---"
T "POST /flashcards/decks" POST "/flashcards/decks" @{ name="Algebra Deck" } | Out-Null
T "GET /flashcards/decks" GET "/flashcards/decks" | Out-Null
T "GET /flashcards/due-today" GET "/flashcards/due-today" | Out-Null
T "GET /study-plans/me" GET "/study-plans/me" | Out-Null
T "POST /study-plans/regenerate" POST "/study-plans/regenerate" @{} | Out-Null

Write-Host "--- BOOKMARKS ---"
$qs = Invoke-RestMethod -Uri "$base/questions?page=1&limit=1" -Headers $script:H
$qId = $qs.questions[0].id
T "POST /bookmarks" POST "/bookmarks" @{ questionId=$qId } | Out-Null
T "GET /bookmarks" GET "/bookmarks" | Out-Null
T "DELETE /bookmarks/:id" DELETE "/bookmarks/$qId" | Out-Null

Write-Host "--- COMMUNITY ---"
$grp = T "POST /groups" POST "/groups" @{ name="WAEC 2026 Prep"; examType="WAEC" }
T "GET /groups" GET "/groups" | Out-Null
T "GET /groups/:id/messages" GET "/groups/$($grp.id)/messages" | Out-Null
$fq = T "POST /forums/questions" POST "/forums/questions" @{ title="How to solve quadratic equations?"; body="Need help with factorization"; tags=@("math") }
T "GET /forums/questions" GET "/forums/questions" | Out-Null
T "GET /forums/questions/:id" GET "/forums/questions/$($fq.id)" | Out-Null
$ans = T "POST /forums/questions/:id/answers" POST "/forums/questions/$($fq.id)/answers" @{ body="Use the quadratic formula" }
T "POST /forums/questions/:id/vote" POST "/forums/questions/$($fq.id)/vote" @{ vote=1 } | Out-Null
T "POST /forums/answers/:id/vote" POST "/forums/answers/$($ans.id)/vote" @{ vote=1 } | Out-Null
T "GET /forums/trending" GET "/forums/trending" | Out-Null
T "GET /live-rooms/upcoming" GET "/live-rooms/upcoming" | Out-Null

Write-Host "--- NOTIFICATIONS ---"
T "GET /notifications" GET "/notifications" | Out-Null
T "PATCH /notifications/read-all" PATCH "/notifications/read-all" @{} | Out-Null

Write-Host "--- TRACKER ---"
$tevents = T "GET /tracker/exams" GET "/tracker/exams"
T "GET /tracker/scholarships" GET "/tracker/scholarships" | Out-Null
if ($tevents -and $tevents.Count -gt 0) {
    T "GET /tracker/:type/:id" GET "/tracker/exam/$($tevents[0].id)" | Out-Null
    T "POST /tracker/reminders" POST "/tracker/reminders" @{ trackerEventId=$tevents[0].id } | Out-Null
}

Write-Host "--- PAYMENTS ---"
T "GET /subscriptions/plans" GET "/subscriptions/plans" | Out-Null
T "GET /subscriptions/me" GET "/subscriptions/me" | Out-Null

Write-Host "--- PARENTS ---"
$inv = T "POST /parents/invite" POST "/parents/invite" @{}
if ($inv) { Write-Host "      PIN=$($inv.pin)" -ForegroundColor Gray }
$uid = $auth.userId
T "GET /parents/students/:id/summary" GET "/parents/students/$uid/summary" | Out-Null
T "GET /parents/students/:id/heatmap" GET "/parents/students/$uid/heatmap" | Out-Null
T "GET /parents/students/:id/activity" GET "/parents/students/$uid/activity?days=7" | Out-Null

Write-Host "--- DASHBOARD ---"
T "GET /dashboard/summary" GET "/dashboard/summary" | Out-Null
T "GET /dashboard/upcoming" GET "/dashboard/upcoming" | Out-Null

Write-Host "--- REFERRALS & SYNC ---"
$me2 = Invoke-RestMethod -Uri "$base/users/me" -Headers $script:H
try {
    Invoke-RestMethod -Uri "$base/referrals/apply" -Method POST -Headers $script:H -Body (@{referralCode=$me2.referralCode}|ConvertTo-Json) | Out-Null
    Write-Host "FAIL  POST /referrals/apply (own code should reject)" -ForegroundColor Red
    $script:fail++
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 400) {
        Write-Host "PASS  POST /referrals/apply (correctly rejects own code)" -ForegroundColor Green
        $script:pass++
    } else {
        Write-Host "FAIL  POST /referrals/apply [HTTP $($_.Exception.Response.StatusCode.value__)]" -ForegroundColor Red
        $script:fail++
    }
}
T "POST /sync/batch" POST "/sync/batch" @{ records=@() } | Out-Null

Write-Host "--- AUTH ---"
T "POST /auth/logout" POST "/auth/logout" @{} | Out-Null

Write-Host ""
Write-Host "=================================================="
if ($script:fail -eq 0) {
    Write-Host "RESULT: $($script:pass) PASSED  |  $($script:fail) FAILED  |  $($script:pass+$script:fail) TOTAL" -ForegroundColor Green
} else {
    Write-Host "RESULT: $($script:pass) PASSED  |  $($script:fail) FAILED  |  $($script:pass+$script:fail) TOTAL" -ForegroundColor Yellow
}
Write-Host "=================================================="