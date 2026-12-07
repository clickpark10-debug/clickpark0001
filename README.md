# 1004섬 디지털북 교사용 빈 사본

이 저장소에는 앱 코드, 예시 그림 및 빈 데이터베이스 구조만 포함됩니다.

## 내 학급용 사본 배포

[Cloudflare에서 내 학급용 사본 만들기](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fclickpark10-debug%2Fclickpark0001)

Cloudflare에 로그인하고 GitHub를 연결한 뒤 배포합니다. 학급 데이터와 첨부 파일은 배포한 선생님의 Cloudflare 계정에 저장됩니다.

## 첫 학급 설정

1. 배포된 Worker의 설정 → Variables and Secrets에서 `SITE_SETUP_KEY`를 Secret으로 추가합니다.
2. 24자 이상의 무작위 문자열을 입력합니다. 비밀 값은 저장소나 채팅에 적지 않습니다.
3. 사이트 주소를 열어 **내 학급 책 시작하기**에 비밀 값과 새 교사 로그인 정보를 입력합니다.
4. 교사로 로그인해 학급 코드를 만들고 학생 입장 주소를 공유합니다.
5. 학생 입장, MP4 업로드, 교사 게시까지 시험합니다.

공개 GitHub 저장소에는 운영 디지털북의 계정, 학생 명단, 영상, 비밀 키를 올리지 않습니다.
