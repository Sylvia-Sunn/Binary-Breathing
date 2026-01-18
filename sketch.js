// 设计说明
// 我们习惯于认为程序是高效、精准且永恒的。《二进制呼吸》想表达的是一种“数字疲劳”。屏幕上成百上千个问号是繁杂信息的缩影。通过手势将它们捏碎、归零，给沉重的数字系统进行一次“深呼吸”般的泄压。

// 变量定义
let video, handPose, hands = [];       // 摄像头、模型、手部数据
let isPinching = false;                // 手指捏合状态
let originalText = "?";                // 要显示的字符内容
let charObjects = [];                  // 存储所有字符对象的数组
let totalInitialCount = 0;             // 初始化时字符总数
let gameState = "PLAYING";             // 当前游戏状态: PLAYING, SHOW_POPUP, FINISHED
let startTime, endTime, finalTimeStr = ""; // 时间统计

// 配置对象
let config = {
  coldTop:[30,45,100], coldBottom:[50,100,150],   // 冷色背景颜色RGB
  warmTop:[255,186,113], warmBottom:[255,219,212],// 暖色背景颜色RGB
  gradientTop:[0,0,0], gradientBottom:[0,0,0],   // 当前渐变顶部/底部颜色
  gradientAngle:0,                                // 渐变方向角度
  dotPos:{x:0,y:0}, dotSize:5, dotColor:[255,255,255], // 蒲公英中心圆位置/大小/颜色
  stemWeight:5, stemAlpha:160, stemFlexibility:0.12,   // 茎的粗细、透明度、柔韧度
  globalScale:0.45, fontSize:20,                 // 缩放比例和字符字体大小
  numLayers:16, charsPerLayer:40, layerSpacing:28, startRadius:20, jitterAmount:18, // 蒲公英层数、每层字符数、层间距、初始半径、抖动量
  hoverDist:400, maxFocusScale:3, floatRange:200, floatSpeed:0.0006, smoothness:0.2, // 鼠标悬停效果参数
  clickExplosionRadius:160, explosionStrength:16, drag:0.95, tailElasticity:0.12, lineWeight:2, swayAmplitude:50, swaySpeed:0.001 // 飞散/拖尾/摆动参数
};

// 手势
function preload() {
  handPose = ml5.handPose({ flipped: true });  // 预加载模型，设置水平镜像
}

// 初始化画布
function setup(){
  let h=windowHeight, w=h*3/4;                 // 锁定画幅比例
  if(w>windowWidth){w=windowWidth; h=w*4/3;}   // 屏幕自适应
  createCanvas(w,h);                           // 创建画布
  
  video = createCapture(VIDEO);                // 启动摄像头
  video.size(640, 480);                        // 识别分辨率
  video.hide();                                // 隐藏原生视频
  handPose.detectStart(video, results => { hands = results; }); // 持续监听手势

  config.dotPos = {x:width/2, y:height/2+80};  // 初始化中心点
  textFont('Arial');                           
  resetGame();                                 // 初始化游戏
}

// 游戏重置
function resetGame(){
  charObjects = [];                            // 清空对象
  initCharacters();                            // 重新生成
  totalInitialCount = charObjects.length;      // 记录总数
  startTime = millis();                        // 计时开始
  gameState = "PLAYING";                       // 状态：运行中
  isPinching = false;                          // 重置手势状态
}

// 循环
function draw(){
  updateDynamicColorsAndAngle();               // 更新渐变背景颜色和角度
  drawGradientBackground();                    // 绘制渐变背景
  drawProgressBar();                                  // 绘制顶部进度条和计时
    if(gameState === "FINISHED"){ drawEndScreen(); return; } // 若已结束，显示结算界面并停止绘制

  // --- 交互坐标选择（手势优先，鼠标兜底） ---
  let handX = mouseX, handY = mouseY;          // 默认坐标
  let pinchingThisFrame = false;               // 当前帧是否捏合

  if (hands.length > 0) {                      // 如果识别到手
    let indexFinger = hands[0].keypoints[8];   // 食指尖
    let thumb = hands[0].keypoints[4];         // 大拇指尖
    handX = map(indexFinger.x, 0, 640, 0, width); // 坐标映射
    handY = map(indexFinger.y, 0, 480, 0, height);
    let d = dist(indexFinger.x, indexFinger.y, thumb.x, thumb.y); // 计算指尖距离
    if (d < 45) pinchingThisFrame = true;      // 判定捏合
  }

  // 手势触发飞散
  if (pinchingThisFrame && !isPinching) {      
    handleAction(handX, handY);                
  }
  isPinching = pinchingThisFrame;              // 状态同步

  drawProgressBar();                           // 绘制进度条

  // 蒲公英渲染
  push();
  translate(width/2, height/2);                // 缩放中心化
  scale(config.globalScale);                   // 全局缩放
  translate(-width/2, -height/2);              
  
  let vX = (handX-width/2)/config.globalScale+width/2; // 虚拟坐标换算
  let vY = (handY-height/2)/config.globalScale+height/2; 
  let t = millis();                            

  drawDynamicStem(t, vX, vY);                  // 绘制动态茎
  
  noStroke(); fill(255,120);                   // 绘制中心光晕
  circle(config.dotPos.x, config.dotPos.y, config.dotSize*2.5); 
  fill(config.dotColor);                       // 绘制中心圆
  circle(config.dotPos.x, config.dotPos.y, config.dotSize);     

  charObjects = charObjects.filter(c => c.alpha > 0);           // 清除消失字符
  charObjects.forEach(c => c.moving ? c.update() : c.checkInteraction(vX, vY, t)); // 状态更新
  charObjects.sort((a,b)=>a.currentScale-b.currentScale).forEach(c=>c.display());  // 深度排序绘制
  pop();

  drawFingerUI(handX, handY, isPinching);      // 绘制手指指示器

  // 恢复坐标状态
  if(gameState==="PLAYING" && charObjects.length===0){          
    endTime=millis();                                           
    finalTimeStr = ((endTime-startTime)/1000).toFixed(2)+" 秒";  
    gameState="SHOW_POPUP";                                     
  }
  
  if(gameState==="SHOW_POPUP") drawPopup(handX, handY, isPinching); // 绘制弹窗
}

// 核心交互处理
function handleAction(hx, hy) {
  if(gameState === "PLAYING"){                 
    let vX = (hx-width/2)/config.globalScale+width/2;           
    let vY = (hy-height/2)/config.globalScale+height/2;         
    charObjects.forEach(c => {                 
      if(dist(vX, vY, c.displayPos.x, c.displayPos.y) < config.clickExplosionRadius) { 
        c.startFlying();                       
      }
    });
  }
}

// 手指/鼠标位置 UI
function drawFingerUI(x, y, active) {
  push();
  noFill(); stroke(255, active ? 255 : 180); strokeWeight(active ? 4 : 2);
  let r = active ? 20 : 35;                    
  ellipse(x, y, r, r);                         
  if(active) { fill(255, 200); noStroke(); circle(x, y, 8); }
  pop();
}

// 弹窗逻辑（支持双重点击：手势捏合 & 鼠标点击）
function drawPopup(hx, hy, pinching){
  fill(0,100); rect(0,0,width,height);         
  let pw=300, ph=200, bx=width/2-pw/2, by=height/2-ph/2; 
  
  push();
  translate(bx, by);                           
  fill(255); noStroke(); rect(0,0,pw,ph,15);   
  fill(50); textAlign(CENTER, TOP); textSize(22); text("已归零", pw/2, 30); 
  textSize(18); text(`用时: ${finalTimeStr}`, pw/2, 65); text("是否再来一次？", pw/2, 95);

  // 判定当前“指示器”是否在按钮上
  let hoverYes = (hx > bx+40 && hx < bx+140 && hy > by+130 && hy < by+170);
  let hoverNo = (hx > bx+160 && hx < bx+260 && hy > by+130 && hy < by+170);

  // 绘制按钮
  drawInteractiveBtn(90, 150, "是", hoverYes, pinching || (mouseIsPressed && hoverYes), [100, 200, 100]); 
  drawInteractiveBtn(210, 150, "否", hoverNo, pinching || (mouseIsPressed && hoverNo), [200, 100, 100]); 

  // 手势“捏合”触发逻辑
  if(pinching) {                               
    if(hoverYes) resetGame();                  
    if(hoverNo) gameState = "FINISHED";        
  }
  pop();
}

// 鼠标点击逻辑（关键修改点：支持弹窗点击）
function mousePressed(){
  // 1. 如果在游戏中，触发飞散
  if (gameState === "PLAYING") {
    handleAction(mouseX, mouseY);               
  } 
  // 2. 如果在弹窗界面，触发按钮点击
  else if (gameState === "SHOW_POPUP") {
    let pw=300, ph=200, bx=width/2-pw/2, by=height/2-ph/2;
    if(mouseX > bx+40 && mouseX < bx+140 && mouseY > by+130 && mouseY < by+170) {
      resetGame(); // 点击“是”
    }
    if(mouseX > bx+160 && mouseX < bx+260 && mouseY > by+130 && mouseY < by+170) {
      gameState = "FINISHED"; // 点击“否”
    }
  } 
  // 3. 如果在结束画面，点击任意处重启
  else if (gameState === "FINISHED") {
    resetGame();
  }
}

// 其余绘制与类函数
function drawInteractiveBtn(x, y, label, isHover, isDown, baseCol) {
  push(); translate(x, y);                             
  if(isHover) scale(1.1);                      // 悬停缩放
  if(isDown) scale(0.9);                       // 按下缩放反馈
  fill(isHover ? [baseCol[0]+40, baseCol[1]+40, baseCol[2]+40] : baseCol); 
  rectMode(CENTER); rect(0, 0, 100, 40, 8);    
  fill(255); textAlign(CENTER, CENTER); text(label, 0, 0); 
  pop();
}

function updateDynamicColorsAndAngle(){
  let pct = charObjects.length/max(1, totalInitialCount); 
  let cTop = lerpColor(color(...config.warmTop), color(...config.coldTop), pct); 
  let cBot = lerpColor(color(...config.warmBottom), color(...config.coldBottom), pct); 
  config.gradientTop = [red(cTop), green(cTop), blue(cTop)]; 
  config.gradientBottom = [red(cBot), green(cBot), blue(cBot)]; 
  config.gradientAngle = lerp(config.gradientAngle, atan2(mouseY-height/2, mouseX-width/2), 0.05); 
}

// 绘制渐变背景
function drawGradientBackground(){
  let ctx = drawingContext, r=max(width,height);    // 获取canvas绘图上下文和半径
  let x1=width/2+cos(config.gradientAngle+PI)*r, y1=height/2+sin(config.gradientAngle+PI)*r; // 起点坐标
  let x2=width/2+cos(config.gradientAngle)*r, y2=height/2+sin(config.gradientAngle)*r;       // 终点坐标
  let g=ctx.createLinearGradient(x1,y1,x2,y2);      // 创建线性渐变
  g.addColorStop(0, `rgb(${config.gradientTop.map(v=>Math.floor(v)).join(",")})`);   // 顶部颜色
  g.addColorStop(1, `rgb(${config.gradientBottom.map(v=>Math.floor(v)).join(",")})`); // 底部颜色
  ctx.fillStyle=g; ctx.fillRect(0,0,width,height);  // 填充背景
}

// 顶部进度条 + 用时
function drawProgressBar(){
 let progress = charObjects.length/totalInitialCount; // 当前进度比例
  let w=width*0.8, h=10, x=(width-w)/2, y=100;       // 进度条位置尺寸
  noStroke(); fill(255,50); rect(x,y,w,h,5);          // 绘制背景条
  fill(255,255,255,200); rect(x,y,w*progress,h,5);   // 绘制进度条
  textAlign(CENTER,BOTTOM); textSize(25); fill(255); // 设置文字样式
  //text(`【${originalText}】: ${charObjects.length}/${totalInitialCount}`, width/2, y-10); // 显示剩余字符
  if(gameState==="PLAYING") textSize(16), text(`${((millis()-startTime)/1000).toFixed(1)}s`, width/2, y+40); // 实时计时
}

// 茎
function drawDynamicStem(t,mx,my){
  let bx=config.dotPos.x, by=height*2.5, wind=(noise(t*0.0004)-0.5)*50; // 基础位置与风偏移
  let d=dist(mx,my,bx,config.dotPos.y), mf=d<500?map(mx,0,width,50,-50)*config.stemFlexibility:0; // 鼠标影响
  let cx=bx+wind+mf, cy=(config.dotPos.y+by)*0.45;       // 控制点位置
  noFill(); stroke(255,config.stemAlpha); strokeWeight(config.stemWeight); strokeCap(ROUND); // 样式
  beginShape(); vertex(bx,by); quadraticVertex(cx,cy,config.dotPos.x,config.dotPos.y); endShape(); // 绘制曲线
}

// 初始化字符
function initCharacters(){
  let chars=originalText.split(""), idx=0;            // 分割文字为数组
  for(let l=0;l<config.numLayers;l++){                // 遍历层数
    let r=config.startRadius+l*config.layerSpacing, angle=random(TWO_PI); // 半径和起始角度
    for(let i=0;i<config.charsPerLayer;i++){         // 遍历每层字符
      angle+=random(0.1,0.25);                       // 增加角度间隔
      let x=config.dotPos.x+cos(angle)*r+random(-config.jitterAmount,config.jitterAmount); // x坐标
      let y=config.dotPos.y+sin(angle)*r+random(-config.jitterAmount,config.jitterAmount); // y坐标
      charObjects.push(new FlyingChar(chars[idx%chars.length],x,y,angle)); // 添加字符对象
      idx++;                                         // 下标++
    }
  }
}

// 字符类
class FlyingChar{
  constructor(c,x,y,a){
    this.char=c; this.pos=createVector(x,y); this.displayPos=createVector(x,y); // 位置和显示位置
    this.tailPos=createVector(x,y); this.angle=a; this.vel=createVector(0,0); // 拖尾位置、旋转角、速度
    this.alpha=255; this.moving=false; this.hoverOffset=createVector(0,0); this.swayOffset=createVector(0,0); // 状态
    this.currentScale=1; this.noiseSeed=random(10000); this.flyDir=p5.Vector.fromAngle(random(TWO_PI)); // 飞散方向
    this.rotSpeed=random(-0.15,0.15);    // 旋转速度
  }
  checkInteraction(mx,my,t){
    this.swayOffset.set((noise(this.noiseSeed,t*config.swaySpeed)-0.5)*config.swayAmplitude,
                        (noise(this.noiseSeed+500,t*config.swaySpeed)-0.5)*config.swayAmplitude); // 摆动偏移
    let d=dist(mx,my,this.pos.x,this.pos.y), inf=d<config.hoverDist?(x=>x*x*(3-2*x))(map(d,0,config.hoverDist,1,0)):0; // 悬停影响系数
    this.currentScale=lerp(this.currentScale,1+(config.maxFocusScale-1)*inf,config.smoothness); // 缩放
    this.hoverOffset.set(lerp(this.hoverOffset.x,(noise(this.noiseSeed+1000,t*config.floatSpeed)-0.5)*config.floatRange*2*inf,config.smoothness),
                         lerp(this.hoverOffset.y,(noise(this.noiseSeed+1500,t*config.floatSpeed)-0.5)*config.floatRange*2*inf,config.smoothness)); // 浮动
    this.displayPos=p5.Vector.add(this.pos,this.swayOffset); this.displayPos.add(this.hoverOffset); // 最终显示位置
    this.tailPos=this.displayPos.copy();   // 更新拖尾
  }
  update(){
    this.vel.mult(config.drag); this.pos.add(this.vel); this.displayPos=this.pos.copy(); // 更新位置
    this.angle+=this.rotSpeed; this.alpha-=3;                                           // 更新旋转和透明度
    this.tailPos.x=lerp(this.tailPos.x,this.displayPos.x,config.tailElasticity);        // 拖尾X
    this.tailPos.y=lerp(this.tailPos.y,this.displayPos.y,config.tailElasticity);        // 拖尾Y
  }
 display(){
    if(this.alpha<=0) return;                           // 透明则不显示
    if(this.moving){                                    // 飞行状态
      stroke(255,this.alpha*0.5); strokeWeight(config.lineWeight);
      let dragV=p5.Vector.sub(this.tailPos,this.displayPos).limit(50); // 拖尾线
      line(this.displayPos.x,this.displayPos.y,this.displayPos.x+dragV.x*2.5,this.displayPos.y+dragV.y*2.5);
    } else {                                           // 静止状态
      stroke(255,map(this.currentScale,1,config.maxFocusScale,150,40)); strokeWeight(config.lineWeight);
      line(this.displayPos.x,this.displayPos.y,config.dotPos.x,config.dotPos.y); // 绘制连线
    }
    push(); translate(this.displayPos.x,this.displayPos.y); rotate(this.angle+(this.moving?0:PI/2)); if(!this.moving) scale(this.currentScale); // 旋转缩放
    noStroke(); fill(255,this.moving?this.alpha:map(this.currentScale,1,config.maxFocusScale,180,255)); // 填充颜色
    textSize(config.fontSize); textAlign(CENTER,CENTER); text(this.char,0,0); pop(); // 绘制字符
  }
  startFlying(){ if(!this.moving){ this.vel=this.flyDir.copy().mult(config.explosionStrength); this.moving=true; } } // 开始飞散
}

// 弹窗
function drawEndScreen(){
  fill(0,150); rect(0,0,width,height);        
  textAlign(CENTER,CENTER); fill(255); textSize(40); text("已归零", width/2, height/2-60); 
  textSize(20); fill(255,200); text(`总共用时: ${finalTimeStr}`, width/2, height/2+50); 
  textSize(16); text("点击屏幕重启", width/2, height-100); 
}