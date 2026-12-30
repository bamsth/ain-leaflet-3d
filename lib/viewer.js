// 이전 화면이 폰에 남아 있으면 새 화면으로 한 번 넘긴다
if(!location.search.includes('v=4'))location.replace(location.pathname+'?v=4');
