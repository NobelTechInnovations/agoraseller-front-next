'use client';

import { useState, useEffect } from 'react';
import {
  Box, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Typography, CircularProgress, Grid, Card, CardContent, Chip, ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import {
  Search as SearchIcon, Visibility as ViewIcon, TouchApp as ClickIcon,
  ShoppingCart as CartIcon, Payments as RevenueIcon,
} from '@mui/icons-material';
import axiosInstance from '../../../utils/axios';

const PERIODS = ['7d', '30d', '90d'];

function StatCard({ label, value, icon: Icon }) {
  return (
    <Card sx={{ height: '100%', borderRadius: 3 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Icon color="primary" />
          <Box>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Typography variant="h6">{value}</Typography>
          </Box>
        </Box>
      </CardContent>
    </Card>
  );
}

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const { data: session, status } = useSession({
    required: true,
    onUnauthenticated() {
      router.push('/admin/login');
    },
  });

  const [period, setPeriod] = useState('30d');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [journey, setJourney] = useState(null);
  const [productBehavior, setProductBehavior] = useState(null);
  const [searchBehavior, setSearchBehavior] = useState(null);
  const [recPerformance, setRecPerformance] = useState([]);

  useEffect(() => {
    if (status !== 'authenticated' || !session?.accessToken) return;
    axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${session.accessToken}`;

    const fetchAll = async () => {
      try {
        setLoading(true);
        const [o, j, pb, sb, rp] = await Promise.all([
          axiosInstance.get(`/v1/admin/analytics/overview?period=${period}`),
          axiosInstance.get(`/v1/admin/analytics/user-journey?period=${period}`),
          axiosInstance.get(`/v1/admin/analytics/product-behavior?period=${period}`),
          axiosInstance.get(`/v1/admin/analytics/search-behavior?period=${period}`),
          axiosInstance.get(`/v1/admin/analytics/recommendation-performance?period=${period}`),
        ]);
        if (o.data.success) setOverview(o.data.data);
        if (j.data.success) setJourney(j.data.data);
        if (pb.data.success) setProductBehavior(pb.data.data);
        if (sb.data.success) setSearchBehavior(sb.data.data);
        if (rp.data.success) setRecPerformance(rp.data.data);
      } catch (err) {
        console.error('Error fetching platform analytics:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, [status, session, period]);

  if (status === 'loading' || (loading && !overview)) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>;
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight={600}>Platform Analytics</Typography>
          <Typography variant="body2" color="text.secondary">Global, cross-seller behavior and performance — admin only.</Typography>
        </Box>
        <ToggleButtonGroup value={period} exclusive size="small" onChange={(e, v) => v && setPeriod(v)}>
          {PERIODS.map((p) => <ToggleButton key={p} value={p}>{p}</ToggleButton>)}
        </ToggleButtonGroup>
      </Box>

      {/* Overview cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={2.4}><StatCard label="Views" value={overview?.total_views ?? 0} icon={ViewIcon} /></Grid>
        <Grid item xs={12} sm={6} md={2.4}><StatCard label="Searches" value={overview?.total_searches ?? 0} icon={SearchIcon} /></Grid>
        <Grid item xs={12} sm={6} md={2.4}><StatCard label="Add to Cart" value={overview?.total_add_to_cart ?? 0} icon={CartIcon} /></Grid>
        <Grid item xs={12} sm={6} md={2.4}><StatCard label="Purchases" value={overview?.total_purchases ?? 0} icon={ClickIcon} /></Grid>
        <Grid item xs={12} sm={6} md={2.4}><StatCard label="Revenue" value={`₹${(overview?.total_revenue ?? 0).toLocaleString('en-IN')}`} icon={RevenueIcon} /></Grid>
      </Grid>

      {/* User journey funnel */}
      <Paper sx={{ p: 3, mb: 3, borderRadius: 3 }}>
        <Typography variant="subtitle1" fontWeight={600} mb={2}>User Journey Funnel</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {journey && ['search', 'impression', 'click', 'view', 'add_to_cart', 'checkout_started', 'purchase'].map((step, i, arr) => (
            <Box key={step} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Chip label={`${step.replace(/_/g, ' ')}: ${journey[step]}`} color={i === arr.length - 1 ? 'success' : 'default'} />
              {i < arr.length - 1 && <Typography color="text.disabled">→</Typography>}
            </Box>
          ))}
        </Box>
      </Paper>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        {/* Most-viewed / repeated / purchased products */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, borderRadius: 3, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>Most-Viewed Products (Platform-wide)</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow><TableCell>Product</TableCell><TableCell align="right">Views</TableCell><TableCell align="right">Unique Viewers</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {productBehavior?.most_viewed?.map((p) => (
                    <TableRow key={p.product_id}>
                      <TableCell sx={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</TableCell>
                      <TableCell align="right">{p.view_product}</TableCell>
                      <TableCell align="right">{p.unique_viewers}</TableCell>
                    </TableRow>
                  ))}
                  {(!productBehavior?.most_viewed || productBehavior.most_viewed.length === 0) && (
                    <TableRow><TableCell colSpan={3} align="center"><Typography color="text.disabled" variant="body2">No data for this period.</Typography></TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, borderRadius: 3, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>Most-Purchased Products (Platform-wide)</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow><TableCell>Product</TableCell><TableCell align="right">Purchases</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {productBehavior?.most_purchased?.filter(p => p.purchase > 0).map((p) => (
                    <TableRow key={p.product_id}>
                      <TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</TableCell>
                      <TableCell align="right">{p.purchase}</TableCell>
                    </TableRow>
                  ))}
                  {(!productBehavior?.most_purchased?.some(p => p.purchase > 0)) && (
                    <TableRow><TableCell colSpan={2} align="center"><Typography color="text.disabled" variant="body2">No purchases in this period.</Typography></TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Grid>
      </Grid>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        {/* Trending keywords */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, borderRadius: 3, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>Trending Search Keywords</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow><TableCell>Keyword</TableCell><TableCell align="right">Volume</TableCell><TableCell align="right">CTR</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {searchBehavior?.trending_keywords?.map((k) => (
                    <TableRow key={k.keyword}>
                      <TableCell>{k.keyword}</TableCell>
                      <TableCell align="right">{k.volume}</TableCell>
                      <TableCell align="right">{k.click_through_rate}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Grid>

        {/* No-result keywords */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, borderRadius: 3, height: '100%' }}>
            <Typography variant="subtitle1" fontWeight={600} mb={2}>No-Result / Poor-Result Keywords</Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow><TableCell>Keyword</TableCell><TableCell align="right">No-Result Count</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {searchBehavior?.no_result_keywords?.map((k) => (
                    <TableRow key={k.keyword}>
                      <TableCell>{k.keyword}</TableCell>
                      <TableCell align="right"><Chip size="small" color="warning" label={k.no_result_count} /></TableCell>
                    </TableRow>
                  ))}
                  {(!searchBehavior?.no_result_keywords || searchBehavior.no_result_keywords.length === 0) && (
                    <TableRow><TableCell colSpan={2} align="center"><Typography color="text.disabled" variant="body2">No gaps found.</Typography></TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Grid>
      </Grid>

      {/* Recommendation performance */}
      <Paper sx={{ p: 3, borderRadius: 3 }}>
        <Typography variant="subtitle1" fontWeight={600} mb={2}>Recommendation Performance (by Placement)</Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>Placement</TableCell><TableCell align="right">Impressions</TableCell><TableCell align="right">Clicks</TableCell><TableCell align="right">CTR</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {recPerformance.map((r) => (
                <TableRow key={r.placement}>
                  <TableCell>{r.placement}</TableCell>
                  <TableCell align="right">{r.impressions}</TableCell>
                  <TableCell align="right">{r.clicks}</TableCell>
                  <TableCell align="right">{r.ctr}%</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Box>
  );
}
