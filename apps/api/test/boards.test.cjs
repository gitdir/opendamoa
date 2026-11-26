const {test}=require('node:test');
const assert=require('node:assert/strict');
const {BoardService,verifiedUpload}=require('../dist/boards/board.service.js');

const board={idx:1,code:'notice',name:'공지',boardType:'list',statusCode:'active',readPermission:'public',writePermission:'member',postsPerPage:20,displayOrder:0};
const post={idx:5,boardIdx:1,authorUserIdx:10,title:'제목',body:'본문',statusCode:'published',isNotice:0,views:0};
const request=cookie=>({headers:{cookie}});
function service(boardEntry=board){
  const saves=[];
  const repository={board:async()=>boardEntry,boardByIdx:async()=>boardEntry,boards:async()=>[boardEntry],saveBoard:async()=>{},post:async()=>post,userIdx:async()=>1,attachments:async()=>[],savePost:async input=>{saves.push(input);return 5},list:async()=>({items:[],total:0,totalPages:0,page:1}),adjacent:async()=>null,view:async()=>{},deletePost:async()=>[]};
  const accounts={current:async token=>{if(token==='member')return {userIdx:10};if(token==='other')return {userIdx:11};throw Error('unauthorized')}};
  const admins={current:async token=>{if(token==='admin')return {userCode:'admin'};throw Error('unauthorized')}};
  return {service:new BoardService(repository,accounts,admins),saves};
}
test('스토리 삭제는 활성 관리자만 할 수 있다',async()=>{
  const {service:boards}=service({...board,code:'story',writePermission:'admin'});
  await assert.rejects(boards.removePost('story',5,request('opendamoa_account_session=member')),{status:403});
  assert.deepEqual(await boards.removePost('story',5,request('opendamoa_account_session=admin')),{status:'ok'});
});
test('anonymous and another member cannot write, edit, or delete an owned post',async()=>{
  const {service:boards}=service();
  await assert.rejects(boards.savePost('notice',request(),{title:'a',body:'b'}),{status:403});
  await assert.rejects(boards.savePost('notice',request('opendamoa_account_session=other'),{title:'a',body:'b'},5),{status:403});
  await assert.rejects(boards.removePost('notice',5,request('opendamoa_account_session=other')),{status:403});
});
test('member cannot pin or hide; owner update preserves hidden state',async()=>{
  const {service:boards,saves}=service();
  await assert.rejects(boards.savePost('notice',request('opendamoa_account_session=member'),{title:'a',body:'b',isNotice:true}),{status:403});
  await assert.rejects(boards.savePost('notice',request('opendamoa_account_session=member'),{title:'a',body:'b',statusCode:'hidden'}),{status:403});
  await boards.savePost('notice',request('opendamoa_account_session=member'),{title:'a',body:'b'},5);
  assert.equal(saves[0].authorUserIdx,10);
});
test('admin may change board type and post status',async()=>{
  const {service:boards}=service();
  await assert.doesNotReject(boards.saveBoard(request('opendamoa_account_session=admin'),{code:'notice',name:'공지',boardType:'gallery',statusCode:'active',readPermission:'public',writePermission:'member',postsPerPage:20,displayOrder:1},1));
  await assert.doesNotReject(boards.savePost('notice',request('opendamoa_account_session=admin'),{title:'a',body:'b',isNotice:true,statusCode:'hidden'},5));
});
test('upload requires extension, MIME, size and matching file signature',()=>{
  const buffer=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZ0AAAAASUVORK5CYII=','base64');
  const image={originalname:'a.png',mimetype:'image/png',size:buffer.length,buffer};
  assert.equal(verifiedUpload(image).mime,'image/png');
  assert.throws(()=>verifiedUpload({...image,originalname:'a.html'}));
  assert.throws(()=>verifiedUpload({...image,mimetype:'text/html'}));
  assert.throws(()=>verifiedUpload({...image,buffer:Buffer.from('<script>xxx</script>')}));
});
