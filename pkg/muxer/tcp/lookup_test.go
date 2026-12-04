package tcp

import (
	"fmt"
	"net"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/traefik/traefik/v3/pkg/tcp"
)

func TestIndexedMatchMatchesScan(t *testing.T) {
	m, err := NewMuxer([]string{"preferred", "other"})
	require.NoError(t, err)
	rules := []string{
		"HostSNI(`example.com`)", "HostSNI(`EXAMPLE.COM.`)", "HostSNI(`sub.example.com`)",
		"HostSNI(`*.example.com`)", "HostSNI(`**.example.com`)",
		"HostSNI(`example.com`) && ALPN(`h2`)", "ClientIP(`192.0.2.0/24`)",
		"!HostSNI(`example.com`)", "HostSNIRegexp(`^other\\.com$`)",
		"HostSNI(`*`)", "HostSNI(`other.com`, `legacy.com`)",
	}
	for i, rule := range rules {
		syntax := ""
		if i == len(rules)-1 {
			syntax = "v2"
		}
		handler := &tcp.TLSHandler{}
		provider, priority := "other", i%3
		if i == 1 {
			provider, priority = "preferred", 0
		}
		require.NoError(t, m.AddRoute(rule, syntax, priority, provider, handler))
		for _, host := range []string{"example.com", "EXAMPLE.COM", "sub.example.com", "ſub.example.com", "a.b.example.com", "other.com", "legacy.com", "unknown.org", ""} {
			for _, ip := range []string{"192.0.2.1:1234", "198.51.100.1:5678"} {
				addr, err := net.ResolveTCPAddr("tcp", ip)
				require.NoError(t, err)
				meta, err := NewConnData(host, addr, []string{"h2"})
				require.NoError(t, err)
				var expected tcp.Handler
				var catchAll bool
				for _, route := range m.routes {
					if route.matchers.match(meta) {
						expected, catchAll = route.handler, route.catchAll
						break
					}
				}
				actual, actualCatchAll := m.Match(meta)
				if expected == nil {
					assert.Nil(t, actual)
				} else {
					assert.Same(t, expected, actual)
				}
				assert.Equal(t, catchAll, actualCatchAll)
			}
		}
	}
}

func BenchmarkHostSNILookup(b *testing.B) {
	for _, count := range []int{10, 1000, 10000} {
		m, err := NewMuxer(nil)
		require.NoError(b, err)
		handler := &tcp.TLSHandler{}
		for i := range count {
			require.NoError(b, m.AddRoute(fmt.Sprintf("HostSNI(`host-%05d.example.com`)", i), "", count-i, "", handler))
		}
		for _, host := range []string{fmt.Sprintf("host-%05d.example.com", count-1), "unknown.example.com"} {
			for _, indexed := range []bool{false, true} {
				b.Run(fmt.Sprintf("%d/%s/indexed=%t", count, host, indexed), func(b *testing.B) {
					meta := ConnData{serverName: host}
					b.ReportAllocs()
					for b.Loop() {
						if indexed {
							m.Match(meta)
						} else {
							for _, route := range m.routes {
								if route.matchers.match(meta) {
									break
								}
							}
						}
					}
				})
			}
		}
	}
}
