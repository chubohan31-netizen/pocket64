// Hide the obsolete parametric vehicle settings in captions on older posts.
export function parsePost(item){
 return {...item,caption:(item.caption||'').replace(/\s*〔P64\.1\/[0-9/]{15,84}〕$/,'')}
}
