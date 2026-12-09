package middleware

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/require"
)

// fakeCapd 模拟 capd 的 /<siteKey>/siteverify：token "good" 通过，"down" 回 503，其他回 400 不通过。
// 返回调用次数指针，便于断言有没有真的去核验。
func fakeCapd(t *testing.T) (*httptest.Server, *int) {
	t.Helper()
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		require.Equal(t, "/site123/siteverify", r.URL.Path)
		require.Equal(t, "application/json", r.Header.Get("Content-Type"))
		body, _ := io.ReadAll(r.Body)
		var req map[string]string
		require.NoError(t, common.Unmarshal(body, &req))
		require.Equal(t, "secret456", req["secret"])
		w.Header().Set("Content-Type", "application/json")
		switch req["response"] {
		case "good":
			_, _ = w.Write([]byte(`{"success":true}`))
		case "down":
			w.WriteHeader(http.StatusServiceUnavailable)
		default:
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"success":false,"error":"Invalid token"}`))
		}
	}))
	t.Cleanup(srv.Close)
	return srv, &calls
}

func withCapConfig(t *testing.T, endpoint string) {
	t.Helper()
	prev := []any{common.TurnstileCheckEnabled, common.CaptchaProvider, common.CapEndpoint, common.CapSiteKey, common.CapSecretKey}
	common.TurnstileCheckEnabled = true
	common.CaptchaProvider = CaptchaProviderCap
	common.CapEndpoint = endpoint + "/" // 带不带结尾斜杠都要能拼对
	common.CapSiteKey = "site123"
	common.CapSecretKey = "secret456"
	t.Cleanup(func() {
		common.TurnstileCheckEnabled = prev[0].(bool)
		common.CaptchaProvider = prev[1].(string)
		common.CapEndpoint = prev[2].(string)
		common.CapSiteKey = prev[3].(string)
		common.CapSecretKey = prev[4].(string)
	})
}

func newCaptchaRouter(handler gin.HandlerFunc) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/protected", handler, func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"success": true, "message": "passed"})
	})
	return r
}

func doGet(r *gin.Engine, path string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, path, nil)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func passed(w *httptest.ResponseRecorder) bool {
	return strings.Contains(w.Body.String(), `"passed"`)
}

func TestCaptchaCheckCap(t *testing.T) {
	srv, calls := fakeCapd(t)
	withCapConfig(t, srv.URL)
	r := newCaptchaRouter(TurnstileCheck())

	require.True(t, passed(doGet(r, "/protected?turnstile=good")))

	w := doGet(r, "/protected?turnstile=bad")
	require.False(t, passed(w))
	require.Contains(t, w.Body.String(), "Turnstile verification failed")

	w = doGet(r, "/protected")
	require.False(t, passed(w))
	require.Contains(t, w.Body.String(), "Turnstile token is empty")
	require.Equal(t, 2, *calls, "空 token 不应去核验")

	w = doGet(r, "/protected?turnstile=down")
	require.False(t, passed(w), "默认核验服务不可用时拒绝")
	require.Contains(t, w.Body.String(), "temporarily unavailable")
}

func TestCaptchaCheckFailOpen(t *testing.T) {
	srv, _ := fakeCapd(t)
	withCapConfig(t, srv.URL)
	r := newCaptchaRouter(TurnstileCheckFailOpen())

	require.True(t, passed(doGet(r, "/protected?turnstile=down")), "登录：核验服务不可用时放行")
	require.False(t, passed(doGet(r, "/protected?turnstile=bad")), "登录：token 不对仍然拒绝")
	require.False(t, passed(doGet(r, "/protected")), "登录：没有 token 仍然拒绝")

	srv.Close()
	require.True(t, passed(doGet(r, "/protected?turnstile=good")), "登录：连不上核验服务时放行")
}

func TestCaptchaCheckTokenSingleUse(t *testing.T) {
	srv, calls := fakeCapd(t)
	withCapConfig(t, srv.URL)
	r := newCaptchaRouter(TurnstileCheck())

	// 每次都要去 capd 核验，capd 那边 token 用一次就作废；中间件不记「已验证」
	require.True(t, passed(doGet(r, "/protected?turnstile=good")))
	require.False(t, passed(doGet(r, "/protected")))
	require.True(t, passed(doGet(r, "/protected?turnstile=good")))
	require.Equal(t, 2, *calls)
}

func TestCaptchaCheckDisabled(t *testing.T) {
	srv, calls := fakeCapd(t)
	withCapConfig(t, srv.URL)
	common.TurnstileCheckEnabled = false
	r := newCaptchaRouter(TurnstileCheck())
	require.True(t, passed(doGet(r, "/protected")))
	require.Equal(t, 0, *calls)
}

func TestCaptchaPublicFields(t *testing.T) {
	withCapConfig(t, "https://example.com/cap")
	require.Equal(t, "site123", CaptchaPublicSiteKey())
	require.Equal(t, "https://example.com/cap/site123/", CaptchaPublicCapEndpoint())
	require.Equal(t, "https://example.com/cap/site123/siteverify", CapSiteverifyURL())

	common.CaptchaProvider = CaptchaProviderTurnstile
	prev := common.TurnstileSiteKey
	common.TurnstileSiteKey = "0xTURN"
	t.Cleanup(func() { common.TurnstileSiteKey = prev })
	require.Equal(t, "0xTURN", CaptchaPublicSiteKey())
	require.Equal(t, "", CaptchaPublicCapEndpoint())
}
