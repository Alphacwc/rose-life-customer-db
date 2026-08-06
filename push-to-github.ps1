# 玫瑰人生客户库 - GitHub 推送修复脚本
Write-Host "正在修复 Git 凭据并推送代码..." -ForegroundColor Green

Set-Location D:\cudebuddywork\rose-life-demo

# 1. 删除旧的远程地址
git remote remove origin 2>$null
Write-Host "[1/4] 已清除旧远程地址" -ForegroundColor Gray

# 2. 添加新的远程地址
git remote add origin https://github.com/Alphacwc/rose-life-customer-db.git
Write-Host "[2/4] 已添加远程仓库" -ForegroundColor Gray

# 3. 清除 Windows 凭据管理器中的 GitHub 记录
cmdkey /delete:git:https://github.com 2>$null
cmdkey /delete:git:https://github.com/Alphacwc/rose-life-customer-db.git 2>$null
Write-Host "[3/4] 已清除旧凭据" -ForegroundColor Gray

# 4. 推送（会弹出浏览器登录窗口）
Write-Host "[4/4] 正在推送，请稍候..." -ForegroundColor Yellow
Write-Host "如果弹出登录窗口，请选择 'Sign in with your browser' 并授权" -ForegroundColor Cyan
git push -u origin main

Write-Host "完成！" -ForegroundColor Green
pause
