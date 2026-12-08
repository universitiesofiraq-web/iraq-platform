#!/usr/bin/env bash
# فحص صياغة ملفات JavaScript (تشغّله CI من داخل iraq-platform/).
# يفشل إن لم يطابق أي نمط ملفاً واحداً على الأقل (مجلد أُعيدت تسميته مثلاً)،
# حتى لا تنجح الخطوة خضراء دون أن تفحص شيئاً. يفحصه tests/ci_syntax_check.test.mjs.
set -u
shopt -s nullglob

fail=0
files=()

for pat in 'site/js/*.js' 'site/sw.js' 'functions/_lib/*.js' 'netlify/lib/*.mjs'; do
  # shellcheck disable=SC2206  # التوسيع مقصود؛ الأنماط بلا مسافات
  matches=( $pat )
  if [ "${#matches[@]}" -eq 0 ]; then
    echo "::error::لا ملف يطابق النمط $pat (هل تغيّر اسم المجلد؟)"
    fail=1
  fi
  files+=( "${matches[@]}" )
done

api=()
if [ -d functions/api ]; then
  mapfile -t api < <(find functions/api -name '*.js' | sort)
fi
if [ "${#api[@]}" -eq 0 ]; then
  echo "::error::لا ملفات .js داخل functions/api (هل تغيّر اسم المجلد؟)"
  fail=1
fi
files+=( "${api[@]}" )

if [ "${#files[@]}" -eq 0 ]; then
  echo "::error::لم يُفحص أي ملف"
  exit 1
fi

# ملاحظة: في Node 22 يعيد `node --check ملف.js` صفراً لملف ESM (فيه import/export)
# حتى مع خطأ صياغة، لأن المستودع بلا package.json يحدّد "type". لذا يُفحص كل ملف
# .js فيه import/export كوحدة ESM عبر stdin، وهو ما يكشف الخطأ فعلاً.
check() {
  local f="$1"
  case "$f" in
    *.js)
      if grep -qE '^[[:space:]]*(import|export)[[:space:]{*]' "$f"; then
        node --input-type=module --check < "$f"
        return
      fi ;;
  esac
  node --check "$f"
}

for f in "${files[@]}"; do
  check "$f" || { echo "::error file=iraq-platform/$f::خطأ صياغة"; fail=1; }
done

echo "فُحصت صياغة ${#files[@]} ملفاً"
exit $fail
